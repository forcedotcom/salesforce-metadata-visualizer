/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';

interface ArchiveMetadata {
  version: string;
  files: Array<{
    name: string;
    size: number;
    offset: number;
  }>;
  totalSize: number;
}

/**
 * Utility to decompress chunk archive on extension installation
 */
export class ChunkArchiveExtractor {
  private static extractedChunks = new Set<string>();
  private static extensionPath: string;

  /**
   * Initialize with extension path
   */
  static init(extensionPath: string) {
    this.extensionPath = extensionPath;
  }

  /**
   * Extract all chunks from archive on extension activation
   */
  static async extractChunksOnInstall(): Promise<void> {
    if (!this.extensionPath) {
      throw new Error('ChunkArchiveExtractor not initialized. Call init() first.');
    }

    const distPath = path.join(this.extensionPath, 'dist');
    const archivePath = path.join(distPath, 'chunks.archive.gz');

    // Only extract if archive exists (indicates new deployment or first run)
    if (!fs.existsSync(archivePath)) {
      console.log('📦 No chunk archive found - chunks already extracted or development mode');
      return;
    }

    try {
      console.log('📦 Extracting chunks from archive...');
      await this.extractArchive(archivePath, distPath);

      // Delete archive after successful extraction to save space
      fs.unlinkSync(archivePath);
      console.log('✅ Chunk extraction completed and archive deleted');
    } catch (error) {
      console.error('❌ Failed to extract chunks:', error);
      // Keep archive for retry on next activation
      throw error;
    }
  }


  /**
   * Extract archive to individual chunk files
   */
  private static async extractArchive(archivePath: string, distPath: string): Promise<void> {
    // Read and decompress archive
    const compressedData = fs.readFileSync(archivePath);
    const archiveBuffer = zlib.gunzipSync(compressedData);

    // Parse archive structure
    const metadataLength = archiveBuffer.readUInt32BE(0);
    const metadataBuffer = archiveBuffer.subarray(4, 4 + metadataLength);
    const metadata: ArchiveMetadata = JSON.parse(metadataBuffer.toString('utf8'));

    console.log(`📦 Archive contains ${metadata.files.length} files (${metadata.totalSize} bytes)`);

    // Extract each file
    const dataStartOffset = 4 + metadataLength;

    for (const fileInfo of metadata.files) {
      const startOffset = dataStartOffset + fileInfo.offset;
      const endOffset = startOffset + fileInfo.size;
      const fileData = archiveBuffer.subarray(startOffset, endOffset);

      const outputPath = path.join(distPath, fileInfo.name);

      try {
        fs.writeFileSync(outputPath, fileData);
        this.extractedChunks.add(fileInfo.name);
        console.log(`📄 Extracted: ${fileInfo.name} (${fileInfo.size} bytes)`);
      } catch (error) {
        console.error(`❌ Failed to extract ${fileInfo.name}:`, error);
        throw error;
      }
    }

    console.log(`📦 Extracted ${this.extractedChunks.size} chunk files`);
  }

  /**
   * Cleanup extracted chunks (call on extension deactivation)
   */
  static cleanup(): void {
    if (!this.extensionPath) {
      return;
    }

    const distPath = path.join(this.extensionPath, 'dist');

    for (const chunkName of this.extractedChunks) {
      try {
        const chunkPath = path.join(distPath, chunkName);
        if (fs.existsSync(chunkPath)) {
          fs.unlinkSync(chunkPath);
          console.log(`🧹 Cleaned up extracted chunk: ${chunkName}`);
        }
      } catch (error) {
        console.warn(`⚠️ Failed to cleanup ${chunkName}:`, error);
      }
    }

    this.extractedChunks.clear();
  }

  /**
   * Check if chunks are extracted and ready
   */
  static areChunksReady(): boolean {
    if (!this.extensionPath) {
      return false;
    }

    const distPath = path.join(this.extensionPath, 'dist');
    const archivePath = path.join(distPath, 'chunks.archive.gz');

    // If archive exists, chunks are not ready yet (need to extract)
    if (fs.existsSync(archivePath)) {
      return false;
    }

    // No archive means chunks were already extracted, check if any chunk files exist
    try {
      const files = fs.readdirSync(distPath);
      return files.some(file => file.endsWith('.chunk.js'));
    } catch (error) {
      console.warn('⚠️ Failed to read dist directory:', error);
      return false;
    }
  }

  /**
   * Get archive info for debugging
   */
  static getArchiveInfo(): { exists: boolean; size?: number; extractedFiles: string[] } {
    if (!this.extensionPath) {
      return { exists: false, extractedFiles: [] };
    }

    const archivePath = path.join(this.extensionPath, 'dist', 'chunks.archive.gz');
    const exists = fs.existsSync(archivePath);
    const size = exists ? fs.statSync(archivePath).size : undefined;

    return {
      exists,
      size,
      extractedFiles: Array.from(this.extractedChunks),
    };
  }
}
