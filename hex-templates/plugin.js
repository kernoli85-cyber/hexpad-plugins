// HexPad Official Plugin: Hex Structure Templates (JS, Docked)
function parseBinaryHeader(bytes) {
  const u16le = o => bytes[o] | (bytes[o + 1] << 8);
  const u32be = o => ((bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0;
  const u32le = o => (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0;
  const ascii = (o, n) => Array.from(bytes.slice(o, o + n)).map(b => b >= 32 && b < 127 ? String.fromCharCode(b) : ".").join("");
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) {
    return { format: "PNG Image", fields: [
      { name: "Magic Signature", offset: 0, length: 8, value: "89 50 4E 47 0D 0A 1A 0A", color: "#3b82f6" },
      { name: "IHDR Length", offset: 8, length: 4, value: String(u32be(8)), color: "#10b981" },
      { name: "Chunk Type", offset: 12, length: 4, value: ascii(12, 4), color: "#f59e0b" },
      { name: "Width (px)", offset: 16, length: 4, value: String(u32be(16)), color: "#8b5cf6" },
      { name: "Height (px)", offset: 20, length: 4, value: String(u32be(20)), color: "#ec4899" },
    ]};
  }
  if (bytes.length >= 30 && bytes[0] === 0x50 && bytes[1] === 0x4B && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return { format: "ZIP Archive", fields: [
      { name: "Local File Header", offset: 0, length: 4, value: "PK\x03\x04", color: "#3b82f6" },
      { name: "Version Needed", offset: 4, length: 2, value: String(u16le(4)), color: "#10b981" },
      { name: "Compression Method", offset: 8, length: 2, value: String(u16le(8)), color: "#f59e0b" },
      { name: "Compressed Size", offset: 18, length: 4, value: String(u32le(18)), color: "#8b5cf6" },
      { name: "Filename Length", offset: 26, length: 2, value: String(u16le(26)), color: "#ec4899" },
    ]};
  }
  if (bytes.length >= 16 && ascii(0, 15) === "SQLite format 3") {
    return { format: "SQLite 3 Database", fields: [
      { name: "Header String", offset: 0, length: 16, value: "SQLite format 3", color: "#3b82f6" },
      { name: "Page Size", offset: 16, length: 2, value: String((bytes[16] << 8) | bytes[17]), color: "#10b981" },
    ]};
  }
  if (bytes.length >= 5 && ascii(0, 5) === "%PDF-") {
    return { format: "PDF Document", fields: [
      { name: "PDF Header", offset: 0, length: 8, value: ascii(0, 8), color: "#ef4444" },
    ]};
  }
  if (bytes.length >= 20 && bytes[0] === 0x7F && ascii(1, 3) === "ELF") {
    return { format: "ELF Binary", fields: [
      { name: "ELF Magic", offset: 0, length: 4, value: "\x7FELF", color: "#3b82f6" },
      { name: "Class", offset: 4, length: 1, value: bytes[4] === 2 ? "64-bit" : "32-bit", color: "#10b981" },
      { name: "Endianness", offset: 5, length: 1, value: bytes[5] === 1 ? "Little" : "Big", color: "#f59e0b" },
    ]};
  }
  if (bytes.length >= 64 && bytes[0] === 0x4D && bytes[1] === 0x5A) {
    return { format: "Windows PE / DOS Executable", fields: [
      { name: "DOS Magic", offset: 0, length: 2, value: "MZ", color: "#3b82f6" },
      { name: "PE Header Offset (e_lfanew)", offset: 60, length: 4, value: "0x" + u32le(60).toString(16), color: "#8b5cf6" },
    ]};
  }
  return { format: "Raw Bytes (" + bytes.length + " B)", fields: [
    { name: "First 16 Bytes (ASCII)", offset: 0, length: Math.min(16, bytes.length), value: ascii(0, Math.min(16, bytes.length)), color: "#64748b" },
  ]};
}
api.registerDockPanel({
  id: "hex-templates",
  title: "Hex Templates",
  icon: "🧬",
  side: "right",
  defaultSize: 360,
  render(host, ctx) {
    const bytes = ctx.getHexBytes();
    const res = parseBinaryHeader(bytes);
    host.innerHTML = `
      <div class="v220-dock-form">
        <div class="v220-row" style="justify-content:space-between">
          <strong>${api.esc(res.format)}</strong>
          <span class="v220-muted">${bytes.length} bytes</span>
        </div>
        <div class="v220-list">
          ${res.fields.map(f => `
            <div class="v220-list-item" data-off="${f.offset}" data-len="${f.length}" style="border-left:3px solid ${f.color}">
              <div><strong>${api.esc(f.name)}</strong> <span class="v220-muted">@0x${f.offset.toString(16).toUpperCase()} (${f.length}B)</span></div>
              <code>${api.esc(f.value)}</code>
            </div>
          `).join("")}
        </div>
      </div>
    `;
    host.querySelectorAll("[data-off]").forEach(el => {
      el.addEventListener("click", () => ctx.selectHexRange(Number(el.getAttribute("data-off")), Number(el.getAttribute("data-len"))));
    });
  }
});
api.registerContextMenu({
  id: "ctx-hex-templates",
  label: "Inspect Header with Hex Templates",
  target: "editor",
  action: () => api.openDockPanel("hex-templates", "right")
});
api.registerCommand("Plugin: Hex Structure Templates (Docked)", () => api.openDockPanel("hex-templates", "right"));

const HEXTPL_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="8,1.8 13.5,5 13.5,11 8,14.2 2.5,11 2.5,5"/><path d="M8 1.8v12.4M2.5 5l11 6M13.5 5l-11 6" opacity="0.55"/></svg>';
api.registerToolbarButton({ id: "hex-templates", titleKey: "Hex Structure Templates", iconSvg: HEXTPL_ICON_SVG, order: 95, onClick: () => api.openDockPanel("hex-templates", "right") });
