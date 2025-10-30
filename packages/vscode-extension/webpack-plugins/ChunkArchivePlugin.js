/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

/**
 * Webpack plugin that compresses all chunk files into a single archive
 */
class ChunkArchivePlugin {
  constructor(options = {}) {
    this.options = {
      compressionLevel: 9,
      archiveName: 'chunks.archive.gz',
      deleteOriginals: true,
      ...options
    };
  }

  apply(compiler) {
    compiler.hooks.afterEmit.tapAsync('ChunkArchivePlugin', (compilation, callback) => {
      const outputPath = compilation.outputOptions.path;

      // Find all chunk files
      const chunkFiles = [];
      for (const chunk of compilation.chunks) {
        for (const file of chunk.files) {
          if (file.endsWith('.chunk.js')) {
            chunkFiles.push({
              name: file,
              path: path.join(outputPath, file)
            });
          }
        }
      }

      if (chunkFiles.length === 0) {
        console.log('📦 No chunk files found to archive');
        callback();
        return;
      }

      this.createChunkArchive(chunkFiles, outputPath)
        .then(() => {
          console.log(`✅ Created chunk archive with ${chunkFiles.length} files`);
          callback();
        })
        .catch((error) => {
          console.error('❌ Chunk archive creation failed:', error);
          callback(error);
        });
    });
  }

  async createChunkArchive(chunkFiles, outputPath) {
    const archivePath = path.join(outputPath, this.options.archiveName);

    // Create archive structure: JSON header + concatenated file data
    const archive = {
      version: '1.0',
      files: [],
      totalSize: 0
    };

    let currentOffset = 0;
    const fileDataBuffers = [];

    // Read all chunk files and build archive metadata
    for (const chunkFile of chunkFiles) {
      if (!fs.existsSync(chunkFile.path)) {
        console.warn(`⚠️  Chunk file not found: ${chunkFile.name}`);
        continue;
      }

      const data = fs.readFileSync(chunkFile.path);

      archive.files.push({
        name: chunkFile.name,
        size: data.length,
        offset: currentOffset
      });

      fileDataBuffers.push(data);
      currentOffset += data.length;
      archive.totalSize += data.length;
    }

    // Create the archive: JSON metadata + binary data
    const metadataJson = JSON.stringify(archive);
    const metadataBuffer = Buffer.from(metadataJson, 'utf8');
    const metadataLengthBuffer = Buffer.alloc(4);
    metadataLengthBuffer.writeUInt32BE(metadataBuffer.length, 0);

    // Combine all data
    const allFileData = Buffer.concat(fileDataBuffers);
    const completeArchive = Buffer.concat([
      metadataLengthBuffer,  // 4 bytes: metadata length
      metadataBuffer,        // N bytes: JSON metadata
      allFileData            // M bytes: all file data concatenated
    ]);

    // Compress the entire archive
    const compressedData = zlib.gzipSync(completeArchive, { level: this.options.compressionLevel });

    // Write compressed archive
    fs.writeFileSync(archivePath, compressedData);

    const originalSize = completeArchive.length;
    const compressedSize = compressedData.length;
    const ratio = ((1 - (compressedSize / originalSize)) * 100).toFixed(1);

    console.log(`📦 Archive created: ${originalSize} → ${compressedSize} bytes (${ratio}% smaller)`);
    console.log(`   Files included: ${chunkFiles.map(f => f.name).join(', ')}`);

    // Delete original chunk files if requested
    if (this.options.deleteOriginals) {
      for (const chunkFile of chunkFiles) {
        try {
          if (fs.existsSync(chunkFile.path)) {
            fs.unlinkSync(chunkFile.path);
            console.log(`🗑️  Deleted: ${chunkFile.name}`);
          }
        } catch (error) {
          console.warn(`⚠️  Failed to delete ${chunkFile.name}:`, error.message);
        }
      }
    }
  }
}

module.exports = ChunkArchivePlugin;