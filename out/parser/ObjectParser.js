"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ObjectParser = void 0;
const fast_xml_parser_1 = require("fast-xml-parser");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
class ObjectParser {
    constructor() {
        this.parser = new fast_xml_parser_1.XMLParser({
            ignoreAttributes: false,
            attributeNamePrefix: '@_',
            textNodeName: '#text',
            parseTagValue: false,
            trimValues: true
        });
    }
    /**
     * Extract object name from filename
     * e.g., "Application__c.object-meta.xml" -> "Application__c"
     */
    extractObjectName(filePath) {
        const fileName = path.basename(filePath);
        return fileName.replace('.object-meta.xml', '');
    }
    /**
     * Parse a single .object-meta.xml file
     */
    parseObjectFile(filePath) {
        try {
            const content = fs.readFileSync(filePath, 'utf-8');
            const parsed = this.parser.parse(content);
            if (!parsed.CustomObject) {
                console.warn(`No CustomObject found in ${filePath}`);
                return null;
            }
            const customObject = parsed.CustomObject;
            const objectName = this.extractObjectName(filePath);
            const fields = [];
            const relationships = [];
            // Parse fields
            let fieldArray = customObject.fields;
            if (fieldArray) {
                // Normalize to array if single field
                if (!Array.isArray(fieldArray)) {
                    fieldArray = [fieldArray];
                }
                fieldArray.forEach((field) => {
                    const fieldInfo = {
                        fullName: field.fullName || '',
                        label: field.label,
                        type: field.type || '',
                        referenceTo: field.referenceTo,
                        relationshipName: field.relationshipName,
                        relationshipLabel: field.relationshipLabel,
                        required: field.required === 'true' || field.required === true,
                        description: field.description,
                        length: field.length ? parseInt(field.length) : undefined,
                        precision: field.precision ? parseInt(field.precision) : undefined,
                        scale: field.scale ? parseInt(field.scale) : undefined,
                        externalId: field.externalId === 'true' || field.externalId === true,
                        unique: field.unique === 'true' || field.unique === true
                    };
                    fields.push(fieldInfo);
                    // If this field references another object, it's a relationship
                    if (field.referenceTo && (field.type === 'MasterDetail' || field.type === 'Lookup')) {
                        relationships.push({
                            fromObject: objectName,
                            toObject: field.referenceTo,
                            fieldName: field.fullName,
                            type: field.type,
                            relationshipName: field.relationshipName
                        });
                    }
                });
            }
            return {
                name: objectName,
                label: customObject.label,
                pluralLabel: customObject.pluralLabel,
                filePath,
                fields,
                relationships
            };
        }
        catch (error) {
            console.error(`Error parsing ${filePath}:`, error);
            return null;
        }
    }
    /**
     * Parse multiple object files
     */
    parseObjects(filePaths) {
        const objects = [];
        for (const filePath of filePaths) {
            const obj = this.parseObjectFile(filePath);
            if (obj) {
                objects.push(obj);
            }
        }
        return objects;
    }
}
exports.ObjectParser = ObjectParser;
//# sourceMappingURL=ObjectParser.js.map