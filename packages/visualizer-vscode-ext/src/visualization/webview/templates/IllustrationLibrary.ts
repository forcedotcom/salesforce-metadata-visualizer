/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Centralized library of SVG illustrations used across templates.
 * SVGs are loaded from asset files at build time (webpack asset/source).
 */
import errorIllustrationSvg from './assets/illustrations/error.svg';
import cloudIllustrationSvg from './assets/illustrations/cloud.svg';
import loadingIllustrationSvg from './assets/illustrations/loading-screen.svg';
import unsavedChangesIllustrationSvg from './assets/illustrations/unsaved-screen.svg';

export class IllustrationLibrary {
  /**
   * Error/broken flow illustration (used in ErrorTemplate)
   */
  public static getErrorIllustration(): string {
    return errorIllustrationSvg;
  }

  /**
   * Cloud/unsupported illustration (used in UnsupportedTemplate)
   */
  public static getCloudIllustration(): string {
    return cloudIllustrationSvg;
  }

  /**
   * Loading illustration (used in LoadingTemplate)
   */
  public static getLoadingIllustration(): string {
    return loadingIllustrationSvg;
  }

  /**
   * Unsaved changes illustration (used in UnsavedChangesTemplate)
   */
  public static getUnsavedChangesIllustration(): string {
    return unsavedChangesIllustrationSvg;
  }
}
