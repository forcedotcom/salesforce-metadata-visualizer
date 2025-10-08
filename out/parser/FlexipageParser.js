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
exports.FlexipageParser = void 0;
const fs = __importStar(require("fs"));
const xml2js = __importStar(require("xml2js"));
class FlexipageParser {
    /** Check if a file is a Salesforce FlexiPage file */
    isFlexipageFile(filePath) {
        return filePath.endsWith('.flexipage-meta.xml');
    }
    /** Parse a Salesforce FlexiPage XML file into a structured model */
    async parseFlexipageFile(filePath) {
        try {
            const xmlContent = fs.readFileSync(filePath, 'utf-8');
            const parser = new xml2js.Parser({
                explicitArray: false,
                trim: true,
                normalize: true,
                attrkey: 'attr',
                charkey: 'value',
                explicitCharkey: false
            });
            const result = await parser.parseStringPromise(xmlContent);
            const flexi = result.FlexiPage || result.flexipage || result.flexiPage;
            if (!flexi) {
                throw new Error('Invalid FlexiPage XML: Root FlexiPage element not found');
            }
            const metadata = {
                label: flexi.masterLabel || flexi.label || 'Untitled FlexiPage',
                type: flexi.type || flexi.flexiPageType || 'FlexiPage',
                apiVersion: flexi.apiVersion || '61.0',
                template: flexi.template || flexi.templateName,
                objectType: flexi.sobjectType || flexi.objectType
            };
            const regions = this.parseRegions(flexi);
            return {
                metadata,
                regions
            };
        }
        catch (error) {
            console.error('Error parsing FlexiPage file:', error);
            throw new Error(`Failed to parse FlexiPage file: ${error}`);
        }
    }
    parseRegions(flexi) {
        const regions = [];
        // Common containers that may hold region definitions
        // Examples seen in the wild:
        // - flexiPageRegions.flexiPageRegion
        // - regions.region
        // - region (direct)
        // Normalize to an array of raw region nodes, then map
        let rawRegions = [];
        const candidateContainers = [
            flexi.flexiPageRegions?.flexiPageRegion || flexi.flexiPageRegions,
            flexi.regions?.region || flexi.regions,
            flexi.region
        ].filter(Boolean);
        if (candidateContainers.length > 0) {
            const first = candidateContainers[0];
            rawRegions = Array.isArray(first) ? first : [first];
        }
        rawRegions.forEach((raw) => {
            const regionName = raw.name || raw.regionName || raw.id || 'Region';
            const regionLabel = raw.label || raw.title || undefined;
            const components = this.parseRegionComponents(raw);
            regions.push({
                name: regionName,
                label: regionLabel,
                components
            });
        });
        return regions;
    }
    parseRegionComponents(region) {
        const components = [];
        // Components may be under itemInstances, components, or items
        // Each item might directly be a componentInstance or wrap it
        let rawItems = [];
        const containers = [
            region.itemInstances?.componentInstance || region.itemInstances,
            region.components?.component || region.components,
            region.items?.item || region.items
        ].filter(Boolean);
        if (containers.length > 0) {
            const first = containers[0];
            rawItems = Array.isArray(first) ? first : [first];
        }
        rawItems.forEach((ri) => {
            const comp = ri.componentInstance || ri.component || ri;
            const name = comp.componentName || comp.name || comp.component || 'Component';
            const type = comp.type || comp.componentType;
            const properties = this.parseComponentProperties(comp);
            components.push({ name, type, properties });
        });
        return components;
    }
    parseComponentProperties(comp) {
        const props = [];
        // Known shapes:
        // - componentInstanceProperties.componentInstanceProperty[] with name/value
        // - properties.nameValuePair[] with name/value
        // - properties.property[] or properties[] with key/value
        const pairs = comp.componentInstanceProperties?.componentInstanceProperty
            || comp.componentInstanceProperties
            || comp.properties?.nameValuePair
            || comp.properties?.property
            || comp.properties
            || [];
        const arr = Array.isArray(pairs) ? pairs : [pairs];
        arr.forEach((p) => {
            if (!p)
                return;
            const name = p.name || p.key || p.propertyName || '';
            const value = this.extractTextValue(p.value?.stringValue || p.value?.value || p.value || p.propertyValue || p.defaultValue || '');
            if (name || value) {
                props.push({ name: String(name), value: String(value) });
            }
        });
        return props;
    }
    extractTextValue(value) {
        if (!value)
            return '';
        if (typeof value === 'string')
            return value;
        if (typeof value === 'object') {
            if (value.value)
                return String(value.value);
            if (value._)
                return String(value._);
        }
        return String(value);
    }
}
exports.FlexipageParser = FlexipageParser;
//# sourceMappingURL=FlexipageParser.js.map