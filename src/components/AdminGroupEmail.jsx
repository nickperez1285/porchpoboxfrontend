import React, { useState } from "react";
import { apiPost } from "../utils/apiClient";

const sectionStyle = {
  background: "#fff",
  border: "1px solid rgba(0,0,0,0.08)",
  borderRadius: 20,
  padding: 24,
  boxShadow: "0 12px 28px rgba(0,0,0,0.08)",
};

const labelStyle = {
  fontSize: 12,
  color: "#8a6a00",
  letterSpacing: 1,
  textTransform: "uppercase",
  marginBottom: 6,
};

const inputStyle = {
  width: "100%",
  padding: "10px 14px",
  borderRadius: 10,
  border: "1px solid #ddd",
  fontSize: 14,
  boxSizing: "border-box",
  outline: "none",
  marginBottom: 14,
};

const textareaStyle = {
  ...inputStyle,
  minHeight: 160,
  resize: "vertical",
  fontFamily: "monospace",
};

const btnStyle = {
  padding: "12px 24px",
  background: "#121212",
  color: "#fff",
  border: "none",
  borderRadius: 10,
  fontWeight: 600,
  fontSize: 14,
  cursor: "pointer",
};

const btnDisabledStyle = {
  ...btnStyle,
  opacity: 0.5,
  cursor: "not-allowed",
};

const MAX_ATTACHMENT_COUNT = 5;
const MAX_ATTACHMENT_SIZE = 3 * 1024 * 1024;
const MAX_TOTAL_ATTACHMENT_SIZE = 3 * 1024 * 1024;

const fileToAttachment = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error(`Unable to read ${file.name}.`));
        return;
      }

      const base64Start = reader.result.indexOf(",");
      if (base64Start < 0) {
        reject(new Error(`Unable to encode ${file.name}.`));
        return;
      }

      resolve({
        filename: file.name,
        content: reader.result.slice(base64Start + 1),
        content_type: file.type || "application/octet-stream",
      });
    };
    reader.onerror = () => reject(new Error(`Unable to read ${file.name}.`));
    reader.readAsDataURL(file);
  });

const formatFileSize = (bytes) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const AdminGroupEmail = () => {
  const [subject, setSubject] = useState("");
  const [html, setHtml] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [attachmentError, setAttachmentError] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);

  const handleAttachmentSelect = (event) => {
    const selectedFiles = Array.from(event.target.files || []);
    event.target.value = "";
    if (selectedFiles.length === 0) return;

    const nextAttachments = [...attachments, ...selectedFiles];
    if (nextAttachments.length > MAX_ATTACHMENT_COUNT) {
      setAttachmentError(`You can attach up to ${MAX_ATTACHMENT_COUNT} files.`);
      return;
    }

    if (selectedFiles.some((file) => file.size === 0)) {
      setAttachmentError("Empty files cannot be attached.");
      return;
    }

    if (selectedFiles.some((file) => file.size > MAX_ATTACHMENT_SIZE)) {
      setAttachmentError("Each attachment must be 3 MB or smaller.");
      return;
    }

    const totalSize = nextAttachments.reduce((sum, file) => sum + file.size, 0);
    if (totalSize > MAX_TOTAL_ATTACHMENT_SIZE) {
      setAttachmentError("Attachments must total 3 MB or less.");
      return;
    }

    setAttachments(nextAttachments);
    setAttachmentError("");
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!subject.trim() || !html.trim()) return;

    setSending(true);
    setResult(null);
    try {
      const encodedAttachments = await Promise.all(
        attachments.map(fileToAttachment),
      );
      const response = await apiPost("/api/notifications/group-email", {
        subject: subject.trim(),
        html: html.trim(),
        attachments: encodedAttachments,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Failed to send group email");
      }

      setResult({
        type: data.failed || !data.sent ? "error" : "success",
        message: data.message || "Email sent",
      });
      setSubject("");
      setHtml("");
      setAttachments([]);
      setAttachmentError("");
    } catch (err) {
      setResult({
        type: "error",
        message: err.message || "Failed to send group email",
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <section style={sectionStyle}>
      <div style={{ marginBottom: 18 }}>
        <div style={labelStyle}>Broadcast</div>
        <h3 style={{ margin: "8px 0 0" }}>Group Email to Partners</h3>
        <p style={{ margin: "8px 0 0", color: "#667085", fontSize: 13 }}>
          Only approved partners with an email address will receive this message.
        </p>
      </div>

      <form onSubmit={handleSend}>
        <div style={labelStyle}>Subject</div>
        <input
          type="text"
          placeholder="e.g. Important update regarding package receiving"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          style={inputStyle}
          disabled={sending}
        />

        <div style={labelStyle}>Message (HTML)</div>
        <textarea
          placeholder="<p>Write your message here...</p>"
          value={html}
          onChange={(e) => setHtml(e.target.value)}
          style={textareaStyle}
          disabled={sending}
        />

        <div style={labelStyle}>Attachments</div>
        <input
          type="file"
          multiple
          onChange={handleAttachmentSelect}
          style={inputStyle}
          disabled={sending}
          aria-label="Email attachments"
        />
        <p style={{ margin: "-8px 0 14px", color: "#667085", fontSize: 12 }}>
          Up to {MAX_ATTACHMENT_COUNT} files, 3 MB each (3 MB total).
        </p>
        {attachmentError && (
          <p role="alert" style={{ color: "#cc0000", fontSize: 13 }}>
            {attachmentError}
          </p>
        )}
        {attachments.length > 0 && (
          <ul
            aria-label="Selected attachments"
            style={{ listStyle: "none", padding: 0, margin: "0 0 16px" }}
          >
            {attachments.map((file, index) => (
              <li
                key={`${file.name}-${file.lastModified}-${index}`}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  padding: "8px 0",
                  borderBottom: "1px solid #eee",
                  fontSize: 13,
                }}
              >
                <span>
                  {file.name} ({formatFileSize(file.size)})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAttachments((current) =>
                      current.filter((_, fileIndex) => fileIndex !== index),
                    );
                    setAttachmentError("");
                  }}
                  disabled={sending}
                  aria-label={`Remove ${file.name}`}
                  style={{
                    border: 0,
                    background: "transparent",
                    color: "#b42318",
                    cursor: sending ? "not-allowed" : "pointer",
                  }}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}

        <button
          type="submit"
          disabled={sending || !subject.trim() || !html.trim()}
          style={sending || !subject.trim() || !html.trim() ? btnDisabledStyle : btnStyle}
        >
          {sending ? "Sending..." : "Send to All Approved Partners"}
        </button>
      </form>

      {result && (
        <div
          style={{
            marginTop: 16,
            padding: "12px 16px",
            borderRadius: 10,
            fontSize: 14,
            background: result.type === "success" ? "#e6f7e6" : "#ffe6e6",
            color: result.type === "success" ? "#1a7d1a" : "#cc0000",
          }}
        >
          {result.message}
        </div>
      )}
    </section>
  );
};

export default AdminGroupEmail;
