/*
=========================================================
ADMISSION NOTIFICATIONS
=========================================================

Sends the parent a text message and / or email informing them
that their admission application has been accepted or rejected.

Delivery is configurable through a .env file in the project
root (the dotenv package is already a project dependency):

    # Real SMS via Twilio
    TWILIO_ACCOUNT_SID=...
    TWILIO_AUTH_TOKEN=...
    TWILIO_FROM_NUMBER=+1...

    # Real email via SMTP (npm install nodemailer once)
    SMTP_HOST=smtp.gmail.com
    SMTP_PORT=587
    SMTP_USER=you@gmail.com
    SMTP_PASS=app-password
    NOTIFY_FROM=Peniel International School <you@gmail.com>

Until credentials are provided every notification is recorded
in the `notifications` table and logged to the console, so the
feature works end-to-end without any external account.
*/

const https = require("https");

let nodemailer = null;
try {
    nodemailer = require("nodemailer");
} catch (e) {
    nodemailer = null;
}

try {
    require("dotenv").config();
} catch (e) {
    // dotenv is optional at runtime; the server still works without it.
}


function buildMessage(status, admission) {

    const childName = [admission.child_first_name, admission.child_last_name].filter(Boolean).join(" ");
    const parentName = [admission.parent_first_name, admission.parent_last_name].filter(Boolean).join(" ") || "Parent";
    const className = admission.class_applied || "";
    const session = admission.academic_session || "next academic session";
    const applicationId = admission.application_id || "";

    if (status === "accepted") {

        return {
            subject: "Admission Accepted \u2014 Peniel International School",
            message:
                `Dear ${parentName},\n\n` +
                `Congratulations! ${childName} has been offered admission into ${className} ` +
                `for the ${session} at Peniel International School.\n\n` +
                `Application ID: ${applicationId}\n\n` +
                `We look forward to welcoming your family to our school community. ` +
                "Please watch your inbox/phone for further details from our admissions office.\n\n" +
                "- Peniel International School"
        };

    }

    if (status === "rejected") {

        return {
            subject: "Admission Update \u2014 Peniel International School",
            message:
                `Dear ${parentName},\n\n` +
                `We sincerely regret to inform you that ${childName} has not been offered ` +
                `admission for the ${session} at this time.\n\n` +
                `Application ID: ${applicationId}\n\n` +
                "Thank you for your interest in Peniel International School. " +
                "Please do not hesitate to reach out if you have any questions.\n\n" +
                "- Peniel International School"
        };

    }

    return null;

}


function isConfigured(config) {

    const smtpEnabled =
        Boolean(config.SMTP_HOST && config.SMTP_USER && config.SMTP_PASS);

    const twilioEnabled =
        Boolean(config.TWILIO_ACCOUNT_SID && config.TWILIO_AUTH_TOKEN && config.TWILIO_FROM_NUMBER);

    return { smtpEnabled, twilioEnabled };

}


function sendTwilioSms(config, toNumber, body) {

    return new Promise((resolve) => {

        const sid = config.TWILIO_ACCOUNT_SID;
        const token = config.TWILIO_AUTH_TOKEN;
        const from = config.TWILIO_FROM_NUMBER;

        const form = new URLSearchParams({
            To: toNumber,
            From: from,
            Body: body
        });

        const request = https.request(
            {
                hostname: "api.twilio.com",
                path: `/2010-04-01/Accounts/${sid}/Messages.json`,
                method: "POST",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    "Authorization":
                        "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"),
                    "Content-Length": Buffer.byteLength(form.toString())
                }
            },
            (response) => {

                let raw = "";

                response.setEncoding("utf8");

                response.on("data", (chunk) => {
                    raw += chunk;
                });

                response.on("end", () => {

                    const ok = response.statusCode >= 200 && response.statusCode < 300;

                    if (!ok) {
                        console.error(
                            "Twilio SMS error:",
                            response.statusCode,
                            raw
                        );
                    }

                    resolve({
                        ok,
                        code: response.statusCode,
                        detail: ok ? null : raw
                    });

                });

            }
        );

        request.on("error", (error) => {
            console.error("Twilio SMS request error:", error.message);
            resolve({ ok: false, code: null, detail: error.message });
        });

        request.write(form.toString());
        request.end();

    });

}


async function sendSmtpEmail(config, toEmail, toName, subject, message) {

    if (!nodemailer) {
        return { ok: false, code: null, detail: "nodemailer is not installed. Run: npm install nodemailer" };
    }

    return new Promise((resolve) => {

        const transporter = nodemailer.createTransport({
            host: config.SMTP_HOST,
            port: Number(config.SMTP_PORT || 587),
            secure: config.SMTP_SECURE === "true",
            auth: {
                user: config.SMTP_USER,
                pass: config.SMTP_PASS
            }
        });

        transporter.sendMail(
            {
                from: config.NOTIFY_FROM || config.SMTP_USER,
                to: `"${toName}" <${toEmail}>`,
                subject,
                text: message
            },
            (error, info) => {

                if (error) {
                    console.error("SMTP email error:", error.message);
                    resolve({ ok: false, code: null, detail: error.message });
                    return;
                }

                resolve({ ok: true, code: null, detail: info?.response || "sent" });

            }
        );

    });

}


function recordNotification(db, data) {

    return new Promise((resolve) => {

        db.run(
            `
            INSERT INTO notifications (
                admission_id,
                application_id,
                channel,
                recipient_name,
                recipient_email,
                recipient_phone,
                subject,
                message,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            [
                data.admissionId,
                data.applicationId,
                data.channel,
                data.recipientName,
                data.recipientEmail,
                data.recipientPhone,
                data.subject,
                data.message,
                data.status
            ],
            (error) => {
                if (error) {
                    console.error("Record notification error:", error);
                }
                resolve();
            }
        );

    });

}


/*
=========================================================
Main entry point. Never throws and never blocks the admin
status update: if delivery is not configured yet, the
notification is still recorded and logged.
=========================================================
*/

async function sendAdmissionStatusNotification(db, admission, status) {

    const details = buildMessage(status, admission);

    if (!details) {
        return { notifying: false };
    }

    const config = process.env;
    const { smtpEnabled, twilioEnabled } = isConfigured(config);

    const parentName =
        [admission.parent_first_name, admission.parent_last_name].filter(Boolean).join(" ")?.trim() ||
        "Parent";

    const recipientEmail = admission.parent_email?.trim();
    const recipientPhone = admission.parent_phone?.trim();

    const record = {
        admissionId: admission.id,
        applicationId: admission.application_id,
        recipientName: parentName,
        recipientEmail,
        recipientPhone,
        subject: details.subject,
        message: details.message
    };

    let channel = "log";
    let statusString = "logged";
    let summary = "notification recorded and logged (no sender configured yet)";

    try {

        // Prefer email when the parent gave one and SMTP is configured.
        if (recipientEmail && smtpEnabled) {

            const result = await sendSmtpEmail(
                config,
                recipientEmail,
                parentName,
                details.subject,
                details.message
            );

            channel = "email";
            statusString = result.ok ? "sent" : "failed";
            summary = result.ok
                ? "email sent to " + recipientEmail
                : "email failed: " + (result.detail || "unknown error");

        } else if (recipientPhone && twilioEnabled) {

            const result = await sendTwilioSms(config, recipientPhone, details.message);

            channel = "sms";
            statusString = result.ok ? "sent" : "failed";
            summary = result.ok
                ? "text message sent to " + recipientPhone
                : "SMS failed: " + (result.detail || "unknown error");

        } else {

            console.log(
                `[notification] ${status} application ${admission.application_id} ` +
                `for ${parentName} (${recipientEmail || "no email"} / ${recipientPhone || "no phone"}): ` +
                (smtpEnabled ? "SMTP enabled" : twilioEnabled ? "Twilio enabled" : "no sender configured yet")
            );

        }

    } catch (error) {

        channel = "log";
        statusString = "failed";
        summary = "notification error: " + (error.message || "unknown");

        console.error("Notification error:", error);

    }

    await recordNotification(db, { ...record, channel, status: statusString });

    return {
        notifying: true,
        channel,
        status: statusString,
        summary
    };

}


module.exports = {
    sendAdmissionStatusNotification
};