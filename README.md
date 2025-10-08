# Salesforce Metadata Visualizer

A VS Code extension that provides **side-by-side interactive previews** of Salesforce metadata files, including **Data Model ERD diagrams** and **Flow visualizations**.

## Features
- 🔷 **Automatic Preview**: Opens a Visualizer Panel automatically when you open any supported file
- 📊 **Multiple Diagram Types**: Supports ERD, Class Diagram, and Flow visualizations
- 🖱️ **Interactive Elements**: Click on objects and flow elements to see detailed information
- 🔍 **Zoom & Pan**: Navigate large diagrams with mouse wheel zoom and click-drag panning
- ⚠️ **Smart File Detection**: Shows helpful messages for unsupported file types

    1. 🔷 **Data Model Diagrams**: Opens a diagram panel automatically when you open any `.object-meta.xml` file
        - 📊 **Two Diagram Types**:
            - **Class Diagram** (Default): User-friendly UML class diagram showing objects with fields, types, and relationships
            - **ERD (Entity Relationship Diagram)**: Technical database-style diagram showing entities and cardinality
        - 🔀 **Easy Switching**: Toggle between Class Diagram and ERD views with modern tab buttons
        - 🖱️ **Interactive Objects**: Click on any object in either diagram to see comprehensive field details:
            - Field names, types, and data types
            - Required fields and default values
            - Object types for lookups
            - Field labels and descriptions
        - 📊 **Complete Data Model**: Shows ALL Salesforce objects in your workspace with their relationships
        - 🎯 **Smart Highlighting**: 
            - Current file object highlighted with subtle purple glow and border
            - Selected object highlighted in blue when clicked
            - Consistent highlighting across both diagram types
        - 🔄 **Live Updates**: Diagram updates automatically when you switch between object files or save changes
        - 🎨 **Beautiful Visualization**: 
            - Uses Mermaid.js to render clean, professional diagrams
            - Modern polished tab design with smooth animations
            - Professional dark theme with color-coded elements
        - 🔗 **Relationship Details**: Shows Master-Detail and Lookup relationships with proper cardinality
        - 📋 **Context-Aware Legends**: Different legends for Class Diagram and ERD that switch automatically
<img width="1728" alt="Hemant-ScreenShot 2025-10-04 at 12 39 21 PM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/ab0eb7a5-aac9-4b17-9d9f-38721fea21c9">
<img width="1728" alt="Hemant-ScreenShot 2025-10-04 at 12 39 33 PM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/32a1bb7b-aeec-4497-8c40-92d17d14830e">
<img width="1720" alt="Hemant-ScreenShot 2025-10-04 at 11 44 03 AM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/93234d24-b669-471f-befe-8e2a34adcb77">
<img width="1723" alt="Hemant-ScreenShot 2025-10-04 at 11 44 23 AM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/7eb609ff-c4dd-4404-8fe3-4803f40eeb46">
<img width="1727" alt="Hemant-ScreenShot 2025-10-04 at 11 45 01 AM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/e173c81a-79c9-47c9-a459-ed6d833d6982">
<img width="1724" alt="Hemant-ScreenShot 2025-10-04 at 11 46 24 AM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/924f7175-d9d4-4d97-bebf-3f947c7c87a8">


    2. ⚡ **Flow Visualization**: Interactive flowchart diagram for `.flow-meta.xml` files
        - 📊 **Interactive Diagram**: Click on any flow element (screen, decision, record operation) to see detailed information
        - 🎯 **Element Details**: View comprehensive details including:
            - **Screens**: All fields with labels, types, data types, and required status
            - **Decisions**: Complete rule logic with conditions, operators, and next paths
            - **Record Operations**: Object type, field assignments, and filter criteria
            - **Descriptions**: Element descriptions and metadata
        - 🔍 **Zoom & Pan**: 
            - Mouse wheel to zoom in/out
            - Click and drag to pan around large diagrams
            - Reset zoom button for quick navigation
        - 🎨 **Professional Styling**: 
            - Color-coded elements (screens in blue, decisions in amber, record operations in purple)
            - Modern dark theme with gradient backgrounds
            - Clear visual hierarchy with proper spacing
        - 📈 **Flow Statistics**: Quick overview of screens, decisions, record operations, and variables
        - 🔄 **Auto-refresh**: Diagram updates automatically when you save flow changes
        - 💡 **Visual Feedback**: Hover effects and pointer cursors on clickable elements
        - 📋 **Comprehensive Legend**: Easy reference for element types
       
<img width="1723" alt="Hemant-ScreenShot 2025-10-04 at 8 25 17 PM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/37042a0f-27dd-44cb-86a8-4db61a0dcd07">
<img width="1728" alt="Hemant-ScreenShot 2025-10-04 at 8 25 25 PM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/344113a2-88c9-4820-aeb5-7c4b68278e36">




    3. 🧩 **FlexiPage Visualization**: Rich layout preview for `.flexipage-meta.xml` files
        - 🧱 **Regions**: Displays each region with its name, type, and mode (when available)
        - 🔌 **Component Instances**: Shows `componentName`, `identifier`, and all `componentInstanceProperties` with types
        - 🧩 **Item Instances**: Renders `fieldInstance` details and nested component instances in the region
        - 👀 **Visibility Rules**: Shows component visibility logic and individual conditions
        - 🧩 **Template Info**: Header includes template name and property count, `sobjectType`, API version
        - 📈 **At-a-glance**: Region and component counts summarized in the header
        
<img width="1546" alt="Screenshot 2025-10-06 at 12 18 03" src="https://git.soma.salesforce.com/apatange/salesforce-metadata-visualizer/assets/27966/3541a956-f109-4338-83e2-79a0a58d820a">
        
    4. 🔐 **Permission Set Visualization**: Modern, comprehensive view for `.permissionset-meta.xml` files
        - 📋 **Object Permissions**: Visual grid showing CRUD operations (Read, Create, Edit, Delete, View All, Modify All) with clear checkmarks and crosses
        - 🔍 **Field Permissions**: Organized by object, showing Read/Edit access for each field with color-coded badges
        - ⚡ **Flow Accesses**: Display enabled flows with status badges
        - 👤 **User Permissions**: Shows enabled user-level permissions
        - 🎨 **Modern Design**: 
            - Beautiful gradient backgrounds and glass-morphism effects
            - Color-coded permission badges (green for enabled, red for disabled)
            - Card-based layout with hover effects
            - Professional dark theme matching ERD styling
        - 📊 **Summary Header**: Quick overview showing license type and total permission count
        - 🔢 **Section Counters**: Each section shows the count of permissions with styled badges
        - 📱 **Responsive Layout**: Adapts to different screen sizes with grid layout
        - 🔄 **Auto-refresh**: Updates automatically when you save permission set changes

## Setup Instructions

### Prerequisites

Before setting up the extension, ensure you have:

- **VS Code** version 1.75.0 or higher
- **Node.js** 18.x or higher (check with `node --version`)
- **npm** 9.x or higher (check with `npm --version`)

### Installation from Source

#### Step 1: Clone or Navigate to the Extension Directory

```bash
git clone <repository-url>
cd salesforce-metadata-visualizer
```

#### Step 2: Install Dependencies

Install all required npm packages:

```bash
npm install
```

This will install:
- TypeScript compiler
- VS Code extension API
- Webpack and loaders
- Mermaid.js for diagram rendering
- fast-xml-parser for parsing Salesforce object metadata
- xml2js for parsing Salesforce flow metadata

#### Step 3: Compile the Extension

Compile TypeScript to JavaScript:

```bash
npm run compile
```

This creates the `out/` directory with compiled JavaScript files.

#### Step 4: Open the Extension in VS Code

```bash
code .
```

This opens the extension project in VS Code.

#### Step 5: Run the Extension in Development Mode

There are two ways to run the extension:

##### Option A: Using F5 (Recommended)

1. Press `F5` in VS Code
2. This launches the **Extension Development Host** (a new VS Code window)
3. The extension is now active in this new window

##### Option B: Using Run and Debug Panel

1. Open the "Run and Debug" panel (`Cmd+Shift+D` on Mac, `Ctrl+Shift+D` on Windows/Linux)
2. Select one of the launch configurations:
   - **Run Extension (No Folder)**: Opens an empty window
   - **Run Extension (With Test Data)**: Opens with test data (if available)
3. Click the green play button or press `F5`

#### Step 6: Test the Extension

In the Extension Development Host window:

1. **Open a Salesforce project** with `.object-meta.xml`, `.flow-meta.xml`, and/or `.permissionset-meta.xml` files
2. **Test Data Model Diagrams**:
   - Click on any object file (e.g., `Application__c.object-meta.xml`)
   - The preview panel should open automatically on the right side
   - You should see a Class Diagram (default) with all objects, their fields, and relationships
   - Click the "ERD" tab to switch to the Entity Relationship Diagram view
   - Click on any object in either diagram to see field details in a side panel
3. **Test Flow Preview**:
   - Click on any flow file (e.g., `RecruitmentScreening.flow-meta.xml`)
   - The preview panel should show an interactive flowchart
   - Click on any element to see detailed information
4. **Test Permission Set Visualization**:
   - Click on any permission set file (e.g., `Recruitment_Screening_Flow_Execute.permissionset-meta.xml`)
   - The preview panel should display a modern breakdown of all permissions
   - View object permissions, field permissions, flow accesses, and user permissions

### Reloading Changes

After making code changes:

1. **Recompile**: Run `npm run compile` in the terminal (or use watch mode)
2. **Reload Extension**: In the Extension Development Host, press `Cmd+R` (Mac) or `Ctrl+R` (Windows/Linux)

### Watch Mode (Recommended for Development)

For automatic recompilation on file changes:

```bash
npm run watch
```

Keep this running in a terminal while developing. You'll still need to reload the Extension Development Host to see changes.

## Usage

### Automatic Preview

#### For Data Model Diagrams (Class Diagram & ERD):
1. Open any Salesforce project with `.object-meta.xml` files
2. Click on any `.object-meta.xml` file (e.g., `Application__c.object-meta.xml`)
3. The **Metadata Visualizer** panel opens automatically on the right side
4. **By default, Class Diagram is shown** - a user-friendly view with fields visible in each object box
5. **Toggle to ERD view** by clicking the "ERD" tab button for a technical database-style diagram
6. Both diagram types show:
   - ALL objects in your workspace with their relationships
   - The currently opened object highlighted with a purple glow
   - Master-Detail and Lookup relationships
7. **Click on any object** in either diagram to see comprehensive field details in a side panel:
   - Field names, types, and data types
   - Required fields and default values
   - Object types for lookups
   - Field descriptions
8. The selected object is highlighted in blue
9. Context-aware legends switch automatically between Class Diagram and ERD

#### For Flow Diagrams:
1. Open any Salesforce project with `.flow-meta.xml` files
2. Click on any `.flow-meta.xml` file (e.g., `RecruitmentScreening.flow-meta.xml`)
3. The **Metadata Visualizer** panel opens automatically showing the flow diagram
4. View flow statistics at the top (screens, decisions, record operations, variables)
5. **Click on any element** (screen, decision, record operation) to see detailed information:
   - Screen fields with types and requirements
   - Decision rules with conditions
   - Record operation details with field assignments and filters
6. Use **mouse wheel to zoom** in/out
7. **Click and drag** to pan around the diagram
8. Use **zoom controls** in the bottom-right corner for precise navigation

#### For Permission Set Visualization:
1. Open any Salesforce project with `.permissionset-meta.xml` files
2. Click on any `.permissionset-meta.xml` file (e.g., `Recruitment_Screening_Flow_Execute.permissionset-meta.xml`)
3. The **Metadata Visualizer** panel opens automatically showing the permission set breakdown
4. View a comprehensive breakdown of:
   - **Flow Accesses**: Shows which flows are accessible with enabled/disabled badges
   - **Object Permissions**: Visual grid showing CRUD operations (Create, Read, Edit, Delete, View All, Modify All) for each object
   - **Field Permissions**: Organized by object, displaying Read/Edit access for each field
   - **User Permissions**: Shows enabled user-level permissions
5. View summary information in the header:
   - Permission set label and name
   - Description (if available)
   - License type
   - Total permission count
6. Each section shows a count badge indicating the number of permissions in that category
7. Modern card-based layout with hover effects for better readability

### Manual Preview

- Open Command Palette (`Cmd+Shift+P` on Mac / `Ctrl+Shift+P` on Windows/Linux)
- Type: `Salesforce Metadata: Show Visualizer`
- Press Enter

### Navigation

#### Data Model Diagrams (Class Diagram & ERD):
- **Switch Diagram Types**: Click "Class Diagram" or "ERD" tab buttons to toggle between views
- **Switch Objects**: Click on different `.object-meta.xml` files to see them highlighted in both diagrams
- **View Field Details**: Click on any object in either diagram to see its fields in a side panel
- **Close Field Panel**: Click the "✕ Close" button or click outside the panel
- **Zoom**: Both diagrams auto-fit to the window size and center automatically
- **Refresh**: Save any object file to refresh both diagrams with updated relationships
- **Legend Reference**: Check the bottom legend for object types and relationship meanings

#### Flow Diagrams:
- **View Details**: Click on any flow element to see its complete information
- **Zoom**: Use mouse wheel to zoom in/out
- **Pan**: Click and drag to move around large diagrams
- **Reset View**: Click the reset zoom button to return to original view
- **Refresh**: Save the flow file to reload the diagram with changes

### Unsupported Files
- Opening non-metadata files shows: "The Salesforce Metadata Visualizer does not support this metadata."

## Development

### Build Commands

```bash
# Install dependencies
npm install

# Compile TypeScript to JavaScript
npm run compile

# Watch mode (auto-compile on changes)
npm run watch

# Production build (minified)
npm run package
```

### Available Launch Configurations

In `.vscode/launch.json`:

1. **Run Extension (No Folder)**: 
   - Launches with an empty window
   - Use for clean testing

2. **Run Extension (With Test Data)**: 
   - Opens the `_test-data-backup` folder
   - Use for quick testing with sample objects

### Testing Workflow

1. Open the extension project in VS Code
2. Make your code changes
3. Run `npm run compile` (or have `npm run watch` running)
4. Press `F5` to launch Extension Development Host
5. Test your changes
6. Reload with `Cmd+R` / `Ctrl+R` to see updates
7. Check Developer Tools console for logs (`Help` > `Toggle Developer Tools`)

### Debugging

- **Set Breakpoints**: Click in the gutter next to line numbers in TypeScript files
- **Debug Console**: View logs and errors while debugging
- **Console Logs**: Use `console.log()` in your code to debug
- **Developer Tools**: In Extension Development Host, open `Help` > `Toggle Developer Tools`

### Adding New Metadata Types

The architecture makes it easy to add support for new metadata types. The extension currently supports:
- ✅ **Custom Objects** (`.object-meta.xml`) - ERD and Class diagrams
- ✅ **Flows** (`.flow-meta.xml`) - Interactive flowchart with zoom, pan, and detailed element information

To add support for additional metadata types (e.g., Approval Processes, Lightning Pages, Permission Sets):

1. **Create a Parser** (e.g., `src/parser/ApprovalProcessParser.ts`)
   - Parse the XML/metadata file structure
   - Extract relevant data into a structured interface

2. **Create a Diagram Generator** (e.g., `src/preview/ApprovalProcessDiagramGenerator.ts`)
   - Generate Mermaid diagram syntax or custom HTML
   - Add interactivity, styling, and user controls

3. **Update PreviewManager** (`src/preview/PreviewManager.ts`)
   - Add file detection logic
   - Add preview generation logic
   - Handle file save/update events

4. **Update Extension** (`src/extension.ts`)
   - Add file pattern detection in event handlers
   - Update supported file checks

---

**Enjoy visualizing your Salesforce metadata! 🚀**
