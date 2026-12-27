require("dotenv").config();

const http = require("http");
const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");

const rootDirectory = __dirname;
const port = Number(process.env.PORT) || 3000;
const maxRequestSize = 20 * 1024;

const mimeTypes = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".pdf": "application/pdf"
};

function sendJson(response, statusCode, data) {
    response.writeHead(statusCode, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
    });
    response.end(JSON.stringify(data));
}

function escapeHtml(value) {
    return value.replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#039;"
    })[character]);
}

function parseRequestBody(request) {
    return new Promise((resolve, reject) => {
        let body = "";

        request.on("data", (chunk) => {
            body += chunk;

            if (body.length > maxRequestSize) {
                reject(new Error("Request body is too large."));
                request.destroy();
            }
        });

        request.on("end", () => {
            const contentType = request.headers["content-type"] || "";

            try {
                if (contentType.includes("application/json")) {
                    resolve(JSON.parse(body || "{}"));
                    return;
                }

                if (contentType.includes("application/x-www-form-urlencoded")) {
                    const params = new URLSearchParams(body);
                    resolve(Object.fromEntries(params.entries()));
                    return;
                }

                reject(new Error("Unsupported request content type."));
            } catch (error) {
                reject(error);
            }
        });

        request.on("error", reject);
    });
}

function validateContactData(data) {
    const name = typeof data.name === "string" ? data.name.trim() : "";
    const email = typeof data.email === "string" ? data.email.trim() : "";
    const subject = typeof data.subject === "string" ? data.subject.trim() : "";
    const message = typeof data.message === "string" ? data.message.trim() : "";

    if (!name || !email || !subject || !message) {
        return { error: "Please complete all required fields." };
    }

    if (/[\r\n]/.test(name) || /[\r\n]/.test(subject)) {
        return { error: "Name and subject cannot contain line breaks." };
    }

    if (name.length > 100 || subject.length > 150 || message.length > 5000) {
        return { error: "One or more fields are too long." };
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { error: "Please enter a valid email address." };
    }

    return { name, email, subject, message };
}

function createTransporter() {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
        throw new Error("SMTP environment variables are not configured.");
    }

    return nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 465,
        secure: process.env.SMTP_SECURE !== "false",
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
        }
    });
}

async function handleContactRequest(request, response) {
    try {
        const data = await parseRequestBody(request);
        const contact = validateContactData(data);

        if (contact.error) {
            sendJson(response, 400, { success: false, message: contact.error });
            return;
        }

        const transporter = createTransporter();
        const recipient = process.env.CONTACT_TO || process.env.SMTP_USER;
        const safeName = escapeHtml(contact.name);
        const safeEmail = escapeHtml(contact.email);
        const safeSubject = escapeHtml(contact.subject);
        const safeMessage = escapeHtml(contact.message).replace(/\n/g, "<br>");

        await transporter.sendMail({
            from: `"Portfolio Contact" <${process.env.SMTP_USER}>`,
            to: recipient,
            replyTo: `${contact.name} <${contact.email}>`,
            subject: `Portfolio Contact: ${contact.subject}`,
            text: [
                `Name: ${contact.name}`,
                `Email: ${contact.email}`,
                `Subject: ${contact.subject}`,
                "",
                contact.message
            ].join("\n"),
            html: `
                <h2>New Portfolio Contact Message</h2>
                <p><strong>Name:</strong> ${safeName}</p>
                <p><strong>Email:</strong> ${safeEmail}</p>
                <p><strong>Subject:</strong> ${safeSubject}</p>
                <p><strong>Message:</strong><br>${safeMessage}</p>
            `
        });

        sendJson(response, 200, {
            success: true,
            message: "Your message was sent successfully."
        });
    } catch (error) {
        console.error("Contact form error:", error.message);
        sendJson(response, 500, {
            success: false,
            message: "Your message could not be sent. Please try again later."
        });
    }
}

function serveStaticFile(request, response) {
    const requestUrl = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    const pathname = decodeURIComponent(requestUrl.pathname);
    const publicPaths = ["/", "/index.html", "/style.css", "/script.js"];
    const isPublicAsset = pathname.startsWith("/images/") || pathname.startsWith("/assets/");

    if (!publicPaths.includes(pathname) && !isPublicAsset) {
        sendJson(response, 404, { success: false, message: "Not found." });
        return;
    }

    const relativePath = pathname === "/" ? "index.html" : pathname.slice(1);
    const filePath = path.resolve(rootDirectory, relativePath);

    if (!filePath.startsWith(rootDirectory + path.sep)) {
        sendJson(response, 403, { success: false, message: "Forbidden." });
        return;
    }

    fs.readFile(filePath, (error, data) => {
        if (error) {
            sendJson(response, 404, { success: false, message: "File not found." });
            return;
        }

        response.writeHead(200, {
            "Content-Type": mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream",
            "Cache-Control": "no-cache"
        });
        response.end(data);
    });
}

const server = http.createServer((request, response) => {
    if (request.method === "POST" && request.url === "/api/contact") {
        handleContactRequest(request, response);
        return;
    }

    if (request.method === "GET" && request.url) {
        serveStaticFile(request, response);
        return;
    }

    sendJson(response, 405, { success: false, message: "Method not allowed." });
});

server.listen(port, () => {
    console.log(`Portfolio server is running at http://localhost:${port}`);
});
