import * as fs from 'fs';
import * as xml2js from 'xml2js';

export interface FlowElement {
    name: string;
    label: string;
    type: string;
    locationX?: number;
    locationY?: number;
    connector?: string;
    defaultConnector?: string;
    rules?: FlowRule[];
    fields?: any[];
    inputAssignments?: any[];
    filters?: any[];
    object?: string;
    description?: string;
}

export interface FlowRule {
    name: string;
    label: string;
    connector?: string;
    conditions?: any[];
}

export interface FlowVariable {
    name: string;
    label: string;
    dataType: string;
    isInput: boolean;
    isOutput: boolean;
    isCollection: boolean;
    objectType?: string;
}

export interface FlowChoice {
    name: string;
    choiceText: string;
    dataType: string;
    value: string;
}

export interface FlowMetadata {
    label: string;
    description?: string;
    apiVersion: string;
    processType: string;
    status: string;
}

export interface SalesforceFlow {
    metadata: FlowMetadata;
    elements: FlowElement[];
    variables: FlowVariable[];
    choices: FlowChoice[];
    startElement?: string;
}

export class FlowParser {
    /**
     * Check if a file is a Salesforce Flow file
     */
    isFlowFile(filePath: string): boolean {
        return filePath.endsWith('.flow-meta.xml');
    }

    /**
     * Preprocess XML to handle HTML content and special characters
     * Wraps problematic content in CDATA sections to prevent parsing errors
     */
    private preprocessFieldText(xmlContent: string): string {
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
            const regex = new RegExp(
                `<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`,
                'g'
            );
            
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
                } catch (error) {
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
    async parseFlowFile(filePath: string): Promise<SalesforceFlow> {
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
            const metadata: FlowMetadata = {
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

        } catch (error) {
            console.error('Error parsing flow file:', error);
            throw new Error(`Failed to parse flow file: ${error}`);
        }
    }

    /**
     * Parse flow variables
     */
    private parseVariables(variablesData: any): FlowVariable[] {
        if (!variablesData) {
            return [];
        }

        const varArray = Array.isArray(variablesData) ? variablesData : [variablesData];
        
        return varArray.map((v: any) => ({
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
    private parseChoices(choicesData: any): FlowChoice[] {
        if (!choicesData) {
            return [];
        }

        const choiceArray = Array.isArray(choicesData) ? choicesData : [choicesData];
        
        return choiceArray.map((c: any) => ({
            name: c.name || '',
            choiceText: this.extractTextValue(c.choiceText) || '',
            dataType: c.dataType || 'String',
            value: this.extractTextValue(c.value?.stringValue || c.value) || ''
        }));
    }

    /**
     * Parse all flow elements
     */
    private parseElements(flow: any): FlowElement[] {
        const elements: FlowElement[] = [];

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
            screens.forEach((screen: any) => {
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
            decisions.forEach((decision: any) => {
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
            creates.forEach((create: any) => {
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
            updates.forEach((update: any) => {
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
            lookups.forEach((lookup: any) => {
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
            assignments.forEach((assignment: any) => {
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
    private parseFields(fieldsData: any): any[] {
        if (!fieldsData) {
            return [];
        }
        const fieldArray = Array.isArray(fieldsData) ? fieldsData : [fieldsData];
        return fieldArray.map((f: any) => {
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
    private extractTextValue(value: any): string {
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
    private parseDecisionRules(rulesData: any): FlowRule[] {
        if (!rulesData) {
            return [];
        }

        const ruleArray = Array.isArray(rulesData) ? rulesData : [rulesData];
        
        return ruleArray.map((r: any) => ({
            name: r.name || '',
            label: r.label || r.name || '',
            connector: r.connector?.targetReference,
            conditions: this.parseConditions(r.conditions)
        }));
    }

    /**
     * Parse conditions
     */
    private parseConditions(conditionsData: any): any[] {
        if (!conditionsData) {
            return [];
        }
        const condArray = Array.isArray(conditionsData) ? conditionsData : [conditionsData];
        return condArray.map((c: any) => ({
            leftValueReference: c.leftValueReference || '',
            operator: c.operator || '',
            rightValue: this.extractTextValue(c.rightValue?.stringValue || c.rightValue)
        }));
    }

    /**
     * Parse input assignments
     */
    private parseInputAssignments(assignmentsData: any): any[] {
        if (!assignmentsData) {
            return [];
        }
        const assignArray = Array.isArray(assignmentsData) ? assignmentsData : [assignmentsData];
        return assignArray.map((a: any) => ({
            field: a.field || '',
            value: this.extractTextValue(a.value?.elementReference || a.value?.stringValue || a.value)
        }));
    }

    /**
     * Parse filters
     */
    private parseFilters(filtersData: any): any[] {
        if (!filtersData) {
            return [];
        }
        const filterArray = Array.isArray(filtersData) ? filtersData : [filtersData];
        return filterArray.map((f: any) => ({
            field: f.field || '',
            operator: f.operator || '',
            value: this.extractTextValue(f.value?.elementReference || f.value?.stringValue || f.value)
        }));
    }
}

