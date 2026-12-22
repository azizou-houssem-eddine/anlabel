/**
 * .lblz Archive Specification Oracle
 * Authoritative reference validator for single-file label template zip containers.
 */

const fs = require("fs");
const zlib = require("zlib");

class LblzOracle {
  /**
   * Parses standard ZIP headers from a Buffer without external dependencies.
   */
  static readZipEntries(buffer) {
    const entries = [];
    let offset = 0;

    // Search for Local File Headers: PK\x03\x04 (0x04034b50)
    while (offset < buffer.length - 30) {
      if (buffer.readUInt32LE(offset) === 0x04034b50) {
        const compressionMethod = buffer.readUInt16LE(offset + 8);
        const compressedSize = buffer.readUInt32LE(offset + 18);
        const uncompressedSize = buffer.readUInt32LE(offset + 22);
        const fileNameLength = buffer.readUInt16LE(offset + 26);
        const extraFieldLength = buffer.readUInt16LE(offset + 28);

        const fileNameStart = offset + 30;
        const fileNameEnd = fileNameStart + fileNameLength;
        const fileName = buffer.toString("utf8", fileNameStart, fileNameEnd);

        const dataStart = fileNameEnd + extraFieldLength;
        const dataEnd = dataStart + compressedSize;
        const rawData = buffer.slice(dataStart, dataEnd);

        let data = null;
        try {
          if (compressionMethod === 0) {
            data = rawData;
          } else if (compressionMethod === 8) {
            data = zlib.inflateRawSync(rawData);
          }
        } catch {
          data = null;
        }

        entries.push({
          name: fileName,
          compressionMethod,
          compressedSize,
          uncompressedSize,
          data
        });

        offset = dataEnd;
      } else {
        offset++;
      }
    }

    return entries;
  }

  /**
   * Validates structural compliance and security of an .lblz archive.
   */
  static validateArchiveFile(filePath) {
    const buffer = fs.readFileSync(filePath);
    return this.validateArchiveBuffer(buffer);
  }

  static validateArchiveBuffer(buffer) {
    const errors = [];
    const entries = this.readZipEntries(buffer);
    const entryNames = entries.map(e => e.name);

    // 1. Mandatory template.json
    const templateEntry = entries.find(e => e.name === "template.json");
    if (!templateEntry) {
      errors.push("Missing mandatory 'template.json' in archive root");
    } else if (templateEntry.data) {
      try {
        const templateJson = JSON.parse(templateEntry.data.toString("utf8"));
        if (!templateJson.version) {
          errors.push("template.json missing 'version' property");
        }
        if (!templateJson.media) {
          errors.push("template.json missing 'media' specification");
        }
        if (!Array.isArray(templateJson.elements)) {
          errors.push("template.json missing 'elements' array");
        }
      } catch (err) {
        errors.push(`Failed to parse template.json: ${err.message}`);
      }
    }

    // 2. Mandatory thumbnail.png preview
    const thumbnailEntry = entries.find(e => e.name === "thumbnail.png");
    if (!thumbnailEntry) {
      errors.push("Missing mandatory 'thumbnail.png' in archive root");
    } else if (thumbnailEntry.data) {
      // Validate PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
      const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
      const actualMagic = Array.from(thumbnailEntry.data.slice(0, 8));
      const matches = pngMagic.every((val, idx) => val === actualMagic[idx]);
      if (!matches) {
        errors.push("thumbnail.png is corrupted or does not contain valid PNG magic bytes");
      }
    }

    // 3. Security: Check for path traversal attacks in zip entry names
    for (const name of entryNames) {
      if (name.includes("..") || name.startsWith("/") || name.startsWith("\\")) {
        errors.push(`Archive contains insecure path traversal entry: ${name}`);
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      entryCount: entries.length,
      entries: entryNames
    };
  }
}

module.exports = LblzOracle;
