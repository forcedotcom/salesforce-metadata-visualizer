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
exports.FlowParser = void 0;
const fs = __importStar(require("fs"));
const xml2js = __importStar(require("xml2js"));
class FlowParser {
    /**
     * Check if a file is a Salesforce Flow file
     */
    isFlowFile(filePath) {
        return filePath.endsWith('.flow-meta.xml');
    }
    /**
     * Preprocess XML to handle HTML content and special characters
     * Wraps problematic content in CDATA sections to prevent parsing errors
     */
    preprocessFieldText(xmlContent) {
        // List of tags that commonly contain HTML or special characters
        const tagsToProtect = [
            'fieldText',
            'errorMessage',
            'helpText',
            'description',
            'formulaExpression',
            'stringValue',
            'label',
            'choiceText'
        ];
        let processedContent = xmlContent;
        // Process each tag type - wrap ALL non-empty content in CDATA
        tagsToProtect.forEach(tagName => {
            // Match opening tag, content, closing tag (non-greedy, multiline)
            // This regex handles tags with or without attributes
            const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'g');
            processedContent = processedContent.replace(regex, (match, content) => {
                // Get the opening tag (with any attributes)
                const openTagMatch = match.match(new RegExp(`<${tagName}(?:\\s[^>]*)?>`));
                const openTag = openTagMatch ? openTagMatch[0] : `<${tagName}>`;
                // Skip if empty or whitespace only
                if (!content || !content.trim()) {
                    return match;
                }
                // Skip if already wrapped in CDATA
                if (content.trim().startsWith('<![CDATA[') && content.trim().endsWith(']]>')) {
                    return match;
                }
                // Always wrap non-empty content in CDATA for these tags
                // This prevents any XML parsing issues
                try {
                    // Handle any existing ]]> in content
                    const escapedContent = content.replace(/\]\]>/g, ']]]]><![CDATA[>');
                    return `${openTag}<![CDATA[${escapedContent}]]></${tagName}>`;
                }
                catch (error) {
                    console.error(`Error processing ${tagName}:`, error);
                    return match;
                }
            });
        });
        return processedContent;
    }
    /**
     * Parse a Salesforce Flow XML file
     */
    async parseFlowFile(filePath) {
        try {
            console.log('Reading flow file:', filePath);
            let xmlContent = fs.readFileSync(filePath, 'utf-8');
            console.log('Preprocessing XML to wrap problematic content in CDATA...');
            // Preprocess: Wrap HTML content in fieldText tags with CDATA
            // This handles HTML tags inside <fieldText> elements
            xmlContent = this.preprocessFieldText(xmlContent);
            console.log('Parsing XML with xml2js...');
            // Configure parser with relaxed settings
            const parser = new xml2js.Parser({
                explicitArray: false,
                trim: true,
                normalize: true,
                normalizeTags: false,
                attrkey: 'attr',
                charkey: 'value',
                explicitCharkey: false
            });
            const result = await parser.parseStringPromise(xmlContent);
            console.log('XML parsed successfully');
            const flow = result.Flow;
            // Parse metadata
            const metadata = {
                label: flow.label || 'Untitled Flow',
                description: flow.description || '',
                apiVersion: flow.apiVersion || '61.0',
                processType: flow.processType || 'Flow',
                status: flow.status || 'Draft'
            };
            // Parse variables
            const variables = this.parseVariables(flow.variables);
            // Parse choices
            const choices = this.parseChoices(flow.choices);
            // Parse elements
            const elements = this.parseElements(flow);
            // Get start element
            const startElement = flow.start?.connector?.targetReference || null;
            return {
                metadata,
                elements,
                variables,
                choices,
                startElement
            };
        }
        catch (error) {
            console.error('Error parsing flow file:', error);
            throw new Error(`Failed to parse flow file: ${error}`);
        }
    }
    /**
     * Parse flow variables
     */
    parseVariables(variablesData) {
        if (!variablesData) {
            return [];
        }
        const varArray = Array.isArray(variablesData) ? variablesData : [variablesData];
        return varArray.map((v) => ({
            name: v.name || '',
            label: v.label || v.name || '',
            dataType: v.dataType || 'String',
            isInput: v.isInput === 'true' || v.isInput === true,
            isOutput: v.isOutput === 'true' || v.isOutput === true,
            isCollection: v.isCollection === 'true' || v.isCollection === true,
            objectType: v.objectType
        }));
    }
    /**
     * Parse flow choices
     */
    parseChoices(choicesData) {
        if (!choicesData) {
            return [];
        }
        const choiceArray = Array.isArray(choicesData) ? choicesData : [choicesData];
        return choiceArray.map((c) => ({
            name: c.name || '',
            choiceText: this.extractTextValue(c.choiceText) || '',
            dataType: c.dataType || 'String',
            value: this.extractTextValue(c.value?.stringValue || c.value) || ''
        }));
    }
    /**
     * Parse all flow elements
     */
    parseElements(flow) {
        const elements = [];
        // Parse start element
        if (flow.start) {
            elements.push({
                name: 'START',
                label: 'Start',
                type: 'start',
                locationX: parseInt(flow.start.locationX) || 0,
                locationY: parseInt(flow.start.locationY) || 0,
                connector: flow.start.connector?.targetReference
            });
        }
        // Parse screens
        if (flow.screens) {
            const screens = Array.isArray(flow.screens) ? flow.screens : [flow.screens];
            screens.forEach((screen) => {
                elements.push({
                    name: screen.name,
                    label: screen.label || screen.name,
                    type: 'screen',
                    locationX: parseInt(screen.locationX) || 0,
                    locationY: parseInt(screen.locationY) || 0,
                    connector: screen.connector?.targetReference,
                    fields: this.parseFields(screen.fields),
                    description: this.extractTextValue(screen.description) || ''
                });
            });
        }
        // Parse decisions
        if (flow.decisions) {
            const decisions = Array.isArray(flow.decisions) ? flow.decisions : [flow.decisions];
            decisions.forEach((decision) => {
                const rules = this.parseDecisionRules(decision.rules);
                elements.push({
                    name: decision.name,
                    label: decision.label || decision.name,
                    type: 'decision',
                    locationX: parseInt(decision.locationX) || 0,
                    locationY: parseInt(decision.locationY) || 0,
                    defaultConnector: decision.defaultConnector?.targetReference || decision.defaultConnectorLabel,
                    rules,
                    description: this.extractTextValue(decision.description) || ''
                });
            });
        }
        // Parse record creates
        if (flow.recordCreates) {
            const creates = Array.isArray(flow.recordCreates) ? flow.recordCreates : [flow.recordCreates];
            creates.forEach((create) => {
                elements.push({
                    name: create.name,
                    label: create.label || create.name,
                    type: 'recordCreate',
                    locationX: parseInt(create.locationX) || 0,
                    locationY: parseInt(create.locationY) || 0,
                    connector: create.connector?.targetReference,
                    inputAssignments: this.parseInputAssignments(create.inputAssignments),
                    object: create.object || '',
                    description: this.extractTextValue(create.description) || ''
                });
            });
        }
        // Parse record updates
        if (flow.recordUpdates) {
            const updates = Array.isArray(flow.recordUpdates) ? flow.recordUpdates : [flow.recordUpdates];
            updates.forEach((update) => {
                elements.push({
                    name: update.name,
                    label: update.label || update.name,
                    type: 'recordUpdate',
                    locationX: parseInt(update.locationX) || 0,
                    locationY: parseInt(update.locationY) || 0,
                    connector: update.connector?.targetReference,
                    inputAssignments: this.parseInputAssignments(update.inputAssignments),
                    filters: this.parseFilters(update.filters),
                    object: update.object || '',
                    description: this.extractTextValue(update.description) || ''
                });
            });
        }
        // Parse record lookups
        if (flow.recordLookups) {
            const lookups = Array.isArray(flow.recordLookups) ? flow.recordLookups : [flow.recordLookups];
            lookups.forEach((lookup) => {
                elements.push({
                    name: lookup.name,
                    label: lookup.label || lookup.name,
                    type: 'recordLookup',
                    locationX: parseInt(lookup.locationX) || 0,
                    locationY: parseInt(lookup.locationY) || 0,
                    connector: lookup.connector?.targetReference,
                    filters: this.parseFilters(lookup.filters),
                    object: lookup.object || '',
                    description: this.extractTextValue(lookup.description) || ''
                });
            });
        }
        // Parse assignments
        if (flow.assignments) {
            const assignments = Array.isArray(flow.assignments) ? flow.assignments : [flow.assignments];
            assignments.forEach((assignment) => {
                elements.push({
                    name: assignment.name,
                    label: assignment.label || assignment.name,
                    type: 'assignment',
                    locationX: parseInt(assignment.locationX) || 0,
                    locationY: parseInt(assignment.locationY) || 0,
                    connector: assignment.connector?.targetReference
                });
            });
        }
        return elements;
    }
    /**
     * Parse screen fields
     */
    parseFields(fieldsData) {
        if (!fieldsData) {
            return [];
        }
        const fieldArray = Array.isArray(fieldsData) ? fieldsData : [fieldsData];
        return fieldArray.map((f) => {
            // Handle fieldText which might be wrapped in CDATA or have nested structure
            let fieldText = this.extractTextValue(f.fieldText) || this.extractTextValue(f.label) || '';
            return {
                name: f.name || '',
                fieldText: fieldText,
                fieldType: f.fieldType || '',
                isRequired: f.isRequired === 'true' || f.isRequired === true
            };
        });
    }
    /**
     * Extract text value from potentially nested or CDATA-wrapped content
     */
    extractTextValue(value) {
        if (!value) {
            return '';
        }
        // If it's already a string, return it
        if (typeof value === 'string') {
            return value;
        }
        // If it's an object with a value property (CDATA or nested)
        if (typeof value === 'object') {
            if (value.value) {
                return String(value.value);
            }
            if (value._) {
                return String(value._);
            }
        }
        // Fallback to string conversion
        return String(value);
    }
    /**
     * Parse decision rules
     */
    parseDecisionRules(rulesData) {
        if (!rulesData) {
            return [];
        }
        const ruleArray = Array.isArray(rulesData) ? rulesData : [rulesData];
        return ruleArray.map((r) => ({
            name: r.name || '',
            label: r.label || r.name || '',
            connector: r.connector?.targetReference,
            conditions: this.parseConditions(r.conditions)
        }));
    }
    /**
     * Parse conditions
     */
    parseConditions(conditionsData) {
        if (!conditionsData) {
            return [];
        }
        const condArray = Array.isArray(conditionsData) ? conditionsData : [conditionsData];
        return condArray.map((c) => ({
            leftValueReference: c.leftValueReference || '',
            operator: c.operator || '',
            rightValue: this.extractTextValue(c.rightValue?.stringValue || c.rightValue)
        }));
    }
    /**
     * Parse input assignments
     */
    parseInputAssignments(assignmentsData) {
        if (!assignmentsData) {
            return [];
        }
        const assignArray = Array.isArray(assignmentsData) ? assignmentsData : [assignmentsData];
        return assignArray.map((a) => ({
            field: a.field || '',
            value: this.extractTextValue(a.value?.elementReference || a.value?.stringValue || a.value)
        }));
    }
    /**
     * Parse filters
     */
    parseFilters(filtersData) {
        if (!filtersData) {
            return [];
        }
        const filterArray = Array.isArray(filtersData) ? filtersData : [filtersData];
        return filterArray.map((f) => ({
            field: f.field || '',
            operator: f.operator || '',
            value: this.extractTextValue(f.value?.elementReference || f.value?.stringValue || f.value)
        }));
    }
}
exports.FlowParser = FlowParser;
//# sourceMappingURL=FlowParser.js.map