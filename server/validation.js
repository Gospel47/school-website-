class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function fail(status, message) {
    throw new ApiError(status, message);
}

function trim(value) {
    return typeof value === "string" ? value.trim() : "";
}

function requiredText(value, label, maxLength = 150) {
    const cleaned = trim(value);
    if (!cleaned) fail(400, `${label} is required.`);
    if (cleaned.length > maxLength) fail(400, `${label} is too long.`);
    return cleaned;
}

function optionalText(value, maxLength = 300) {
    const cleaned = trim(value);
    if (!cleaned) return null;
    if (cleaned.length > maxLength) fail(400, `A supplied text field exceeds ${maxLength} characters.`);
    return cleaned;
}

function identifier(value, label) {
    const cleaned = requiredText(value, label, 40);
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/.test(cleaned)) {
        fail(400, `${label} may only contain letters, numbers, dots, dashes and underscores.`);
    }
    return cleaned;
}

function email(value, label = "Email address", required = false) {
    const cleaned = trim(value);
    if (!cleaned) {
        if (required) fail(400, `${label} is required.`);
        return null;
    }
    if (cleaned.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) {
        fail(400, `Enter a valid ${label.toLowerCase()}.`);
    }
    return cleaned.toLowerCase();
}

function password(value, label = "Password") {
    if (typeof value !== "string") fail(400, `${label} is required.`);
    if (value.length < 8) fail(400, `${label} must be at least 8 characters.`);
    if (value.length > 128) fail(400, `${label} must be no more than 128 characters.`);
    return value;
}

function dateString(value, label, required = false) {
    const cleaned = trim(value);
    if (!cleaned) {
        if (required) fail(400, `${label} is required.`);
        return null;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleaned) || Number.isNaN(Date.parse(`${cleaned}T00:00:00Z`))) {
        fail(400, `Enter a valid ${label.toLowerCase()} in YYYY-MM-DD format.`);
    }
    return cleaned;
}

function academicSession(value) {
    const cleaned = requiredText(value, "Academic session", 30);
    const match = cleaned.match(/^(\d{4})\s*(?:\/|-)\s*(\d{4})$/);
    if (!match || Number(match[2]) !== Number(match[1]) + 1) {
        fail(400, "Academic session must look like 2026 / 2027.");
    }
    return `${match[1]} / ${match[2]}`;
}

function term(value) {
    const cleaned = requiredText(value, "Term", 30);
    if (!/^[A-Za-z0-9][A-Za-z0-9\s'-]{1,29}$/.test(cleaned)) {
        fail(400, "Enter a valid term name.");
    }
    return cleaned;
}

function mark(value, label, maximum) {
    if (value === undefined || value === null || value === "") {
        fail(400, `${label} is required.`);
    }
    const number = Number(value);
    if (!Number.isFinite(number) || !Number.isInteger(number) || number < 0 || number > maximum) {
        fail(400, `${label} must be a whole number between 0 and ${maximum}.`);
    }
    return number;
}

function positiveId(value, label = "Record") {
    const number = Number(value);
    if (!Number.isInteger(number) || number < 1) fail(400, `${label} id is invalid.`);
    return number;
}

function choice(value, allowed, label) {
    const cleaned = requiredText(value, label, 40).toLowerCase();
    if (!allowed.includes(cleaned)) {
        fail(400, `${label} must be one of: ${allowed.join(", ")}.`);
    }
    return cleaned;
}

function booleanValue(value, fallback = false) {
    if (value === undefined || value === null || value === "") return fallback;
    if (typeof value === "boolean") return value;
    if ([1, "1", "true", "yes", "on"].includes(String(value).toLowerCase())) return true;
    if ([0, "0", "false", "no", "off"].includes(String(value).toLowerCase())) return false;
    fail(400, "Expected a true or false value.");
}

function ok(res, data = {}, message = "Operation completed successfully", status = 200) {
    return res.status(status).json({
        success: true,
        message,
        data,
        ...data
    });
}

function asyncHandler(handler) {
    return (req, res, next) => {
        Promise.resolve(handler(req, res, next)).catch(next);
    };
}

module.exports = {
    ApiError,
    fail,
    trim,
    requiredText,
    optionalText,
    identifier,
    email,
    password,
    dateString,
    academicSession,
    term,
    mark,
    positiveId,
    choice,
    booleanValue,
    ok,
    asyncHandler
};
