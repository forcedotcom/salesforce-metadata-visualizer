/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

// Shared Jest stub for side-effect CSS imports. core-sdk now ships React
// components (MarqueeSelection, VibeEditPanel, useVibeEdit) that `import './x.css'`;
// any project whose tests transitively load core-sdk's index needs CSS mapped to
// this no-op so Jest does not try to parse the stylesheet as JavaScript.
module.exports = '';
