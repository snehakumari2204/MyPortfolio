// Add a class only when JavaScript is available so content remains visible without it.
document.documentElement.classList.add("js-enabled");

// Load the saved theme, or use light mode as the default.
const themeToggle = document.querySelector(".theme-toggle");
let savedTheme = "light";

try {
    savedTheme = localStorage.getItem("portfolio-theme") || "light";
} catch (error) {
    console.warn("Theme preference could not be read:", error);
}

function applyTheme(theme) {
    const isDark = theme === "dark";
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");

    if (themeToggle) {
        themeToggle.setAttribute("aria-pressed", String(isDark));
        themeToggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
        themeToggle.setAttribute("title", isDark ? "Switch to light mode" : "Switch to dark mode");
    }
}

applyTheme(savedTheme);

if (themeToggle) {
    themeToggle.addEventListener("click", () => {
        const newTheme = document.documentElement.getAttribute("data-theme") === "dark"
            ? "light"
            : "dark";

        applyTheme(newTheme);

        try {
            localStorage.setItem("portfolio-theme", newTheme);
        } catch (error) {
            console.warn("Theme preference could not be saved:", error);
        }
    });
}

const navbar = document.querySelector(".navbar");
const navToggle = document.querySelector(".nav-toggle");
const navLinks = document.querySelectorAll(".nav-links a");
const internalLinks = document.querySelectorAll('a[href^="#"]');

// Toggle the responsive navigation menu and keep accessibility attributes in sync.
if (navbar && navToggle) {
    navToggle.addEventListener("click", () => {
        const isOpen = navbar.classList.toggle("is-open");
        navToggle.setAttribute("aria-expanded", String(isOpen));
        navToggle.setAttribute("aria-label", isOpen ? "Close navigation menu" : "Open navigation menu");
    });

    // Close the menu when the visitor presses Escape.
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && navbar.classList.contains("is-open")) {
            navbar.classList.remove("is-open");
            navToggle.setAttribute("aria-expanded", "false");
            navToggle.setAttribute("aria-label", "Open navigation menu");
            navToggle.focus();
        }
    });
}

// Smoothly scroll to internal sections and close the mobile menu after navigation.
internalLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
        const targetId = link.getAttribute("href");

        if (!targetId || targetId === "#") {
            return;
        }

        const target = document.querySelector(targetId);

        if (!target) {
            return;
        }

        event.preventDefault();
        target.scrollIntoView({ behavior: "smooth", block: "start" });

        if (navbar) {
            navbar.classList.remove("is-open");
        }

        if (navToggle) {
            navToggle.setAttribute("aria-expanded", "false");
            navToggle.setAttribute("aria-label", "Open navigation menu");
        }
    });
});

// Reveal selected elements as they enter the viewport.
const revealElements = document.querySelectorAll(
    "#about, #skills, #projects, #resume, #contact"
);

revealElements.forEach((element) => element.classList.add("reveal"));

if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add("is-visible");
                observer.unobserve(entry.target);
            }
        });
    }, {
        threshold: 0.12,
        rootMargin: "0px 0px -8% 0px"
    });

    revealElements.forEach((element) => revealObserver.observe(element));
} else {
    // Keep content visible in browsers that do not support IntersectionObserver.
    revealElements.forEach((element) => element.classList.add("is-visible"));
}

// Highlight the navigation link for the section currently visible on screen.
const sections = document.querySelectorAll("main section[id]");

function updateActiveNavLink() {
    const headerHeight = document.querySelector(".site-header")?.offsetHeight || 0;
    const scrollPosition = window.scrollY + headerHeight + 120;
    let activeSectionId = "";

    sections.forEach((section) => {
        if (section.offsetTop <= scrollPosition) {
            activeSectionId = section.id;
        }
    });

    navLinks.forEach((link) => {
        const isActive = link.getAttribute("href") === `#${activeSectionId}`;
        link.classList.toggle("active", isActive);
        if (isActive) {
            link.setAttribute("aria-current", "page");
        } else {
            link.removeAttribute("aria-current");
        }
    });
}

let scrollUpdateScheduled = false;

window.addEventListener("scroll", () => {
    if (!scrollUpdateScheduled) {
        window.requestAnimationFrame(() => {
            updateActiveNavLink();
            scrollUpdateScheduled = false;
        });
        scrollUpdateScheduled = true;
    }
});

window.addEventListener("resize", () => {
    // Reset the mobile menu when the layout changes to desktop size.
    if (window.innerWidth > 680 && navbar) {
        navbar.classList.remove("is-open");
        if (navToggle) {
            navToggle.setAttribute("aria-expanded", "false");
            navToggle.setAttribute("aria-label", "Open navigation menu");
        }
    }
});

updateActiveNavLink();

// Validate the contact fields and submit them to the SMTP backend.
const contactForm = document.querySelector(".contact-form");

if (contactForm) {
    const nameField = contactForm.querySelector("#name");
    const emailField = contactForm.querySelector("#email");
    const subjectField = contactForm.querySelector("#subject");
    const messageField = contactForm.querySelector("#message");
    const formStatus = contactForm.querySelector("#contact-form-note");
    const submitButton = contactForm.querySelector('button[type="submit"]');

    [nameField, emailField, subjectField, messageField].forEach((field) => {
        if (!field) {
            return;
        }

        field.addEventListener("input", () => {
            field.setCustomValidity("");
        });
    });

    contactForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        let isValid = true;

        if (nameField && nameField.value.trim() === "") {
            nameField.setCustomValidity("Please enter your name.");
            isValid = false;
        }

        if (emailField && emailField.value.trim() === "") {
            emailField.setCustomValidity("Please enter your email address.");
            isValid = false;
        }

        if (subjectField && subjectField.value.trim() === "") {
            subjectField.setCustomValidity("Please enter a subject.");
            isValid = false;
        }

        if (messageField && messageField.value.trim() === "") {
            messageField.setCustomValidity("Please enter a message.");
            isValid = false;
        }

        if (!isValid || !contactForm.checkValidity()) {
            contactForm.reportValidity();
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Sending...";
        formStatus.textContent = "Sending your message...";

        try {
            const response = await fetch(contactForm.action, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name: nameField.value.trim(),
                    email: emailField.value.trim(),
                    subject: subjectField.value.trim(),
                    message: messageField.value.trim()
                })
            });

            const responseText = await response.text();
            let result;

            try {
                result = JSON.parse(responseText);
            } catch (error) {
                throw new Error("The contact service is unavailable. Please try again later.");
            }

            if (!response.ok || !result.success) {
                throw new Error(result.message || "The message could not be sent.");
            }

            contactForm.reset();
            formStatus.textContent = result.message;
        } catch (error) {
            formStatus.textContent = error.message || "The message could not be sent.";
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Send Message";
        }
    });
}

// Show a back-to-top button after the visitor has scrolled down.
const backToTopButton = document.querySelector(".back-to-top");

if (backToTopButton) {
    backToTopButton.hidden = window.scrollY < 450;

    window.addEventListener("scroll", () => {
        backToTopButton.hidden = window.scrollY < 450;
    });

    backToTopButton.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
    });
}