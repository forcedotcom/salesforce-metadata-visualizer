/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

// Main webview management
export { WebviewHost } from './WebviewHost';

// Templates
export { LoadingTemplate } from './templates/LoadingTemplate';
export { ErrorTemplate } from './templates/ErrorTemplate';
export { UnsupportedTemplate } from './templates/UnsupportedTemplate';
export { UnsavedChangesTemplate } from './templates/UnsavedChangesTemplate';

// Utils
export { HtmlUtils } from './utils/HtmlUtils';

// VS Code host API bootstrap and webview setup (getHostApi, __hostChannel)
export { injectWebviewSetup } from './vscodeHostApiBootstrap';
