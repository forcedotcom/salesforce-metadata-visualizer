/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { createTranslator, type Catalogs } from './index';
import { en } from './catalogs/en';
import { fr } from './catalogs/fr';
import { de } from './catalogs/de';
import { es } from './catalogs/es';
import { ja } from './catalogs/ja';

/** Key of every string the SDK renders. English is the source of truth. */
export type SdkMessageKey = keyof typeof en;

export const sdkCatalogs: Catalogs = { en, fr, de, es, ja };

/** Translate an SDK-owned string for the host-supplied locale. */
export const sdkT = createTranslator(sdkCatalogs) as (
  key: SdkMessageKey,
  params?: Record<string, string | number>
) => string;
