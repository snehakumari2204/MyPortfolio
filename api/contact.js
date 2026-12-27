const nodemailer = require("nodemailer");

function sendJson(response, statusCode, data) {
    response.status(statusCode).json(data);
}

function parseRequestBody(request) {
    if (request.body && typeof request.body === "object") {
        return request.body;
    }

    if (typeof request.body === "string") {
        try {
            return JSON.parse(request.body);
        } catch (error) {
            throw new Error("Invalid JSON request body.");
        }
    }

    return {};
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

function escapeHtml(value) {
    return value.replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#039;"
    })[character]);
}

module.exports = async function handler(request, response) {
    response.setHeader("Cache-Control", "no-store");

    if (request.method === "OPTIONS") {
        response.setHeader("Allow", "POST");
        response.status(204).end();
        return;
    }

    if (request.method !== "POST") {
        sendJson(response, 405, {
            success: false,
            message: "Method not allowed."
        });
        return;
    }

    try {
        const contact = validateContactData(parseRequestBody(request));

        if (contact.error) {
            sendJson(response, 400, {
                success: false,
                message: contact.error
            });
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
};
