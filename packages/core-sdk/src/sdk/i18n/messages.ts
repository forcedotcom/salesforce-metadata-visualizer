/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { createTranslator, type Catalogs } from './index.js';
import { en } from './catalogs/en.js';
import { fr } from './catalogs/fr.js';
import { de } from './catalogs/de.js';
import { es } from './catalogs/es.js';
import { ja } from './catalogs/ja.js';

/** Key of every string the SDK renders. English is the source of truth. */
export type SdkMessageKey = keyof typeof en;

export const sdkCatalogs: Catalogs = { en, fr, de, es, ja };

/** Translate an SDK-owned string for the host-supplied locale. */
export const sdkT = createTranslator(sdkCatalogs) as (
  key: SdkMessageKey,
  params?: Record<string, string | number>
) => string;
