# summary

Start preview for Salesforce metadata components

# description

Starts a local preview server for the specified file type. This command provides a unified entry point for previewing different types of Salesforce metadata components (LWC, React, etc.) by routing to the appropriate preview implementation.

# examples

- Preview an LWC component:

  <%= config.bin %> <%= command.id %> --file-path force-app/main/default/lwc/myComponent/myComponent.js --type lwc --target-org myOrg

- Preview a React component:

  <%= config.bin %> <%= command.id %> --file-path src/components/App.tsx --type react

- Preview with custom port:

  <%= config.bin %> <%= command.id %> --file-path src/components/App.tsx --type react --port 3001

# flags.file-path.summary

Path to the file to preview

# flags.type.summary

Preview type (lwc, react, etc.)

# flags.target-org.summary

Target Salesforce org for authentication (required for some preview types like LWC)

# flags.port.summary

Port number for the preview server (defaults to type-specific port)

# error.no-provider

No preview provider found for type: %s. Available types: %s

# error.no-file

File not found: %s

# error.invalid-type

Invalid preview type: %s. Available types: %s


