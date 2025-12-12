/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Generates unsupported file type HTML for webview
 */
export class UnsupportedTemplate {
  /**
   * Generate unsupported file HTML with message
   */
  public static generate(_fileName: string = 'this file'): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Visualisation not supported</title>
        <style>
          body {
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            height: 100vh;
            margin: 0;
            background: var(--vscode-editor-background);
            color: var(--vscode-editor-foreground);
            font-family: var(--vscode-font-family);
            overflow: hidden;
          }
          .container {
            display: flex;
            flex-direction: column;
            align-items: center;
            text-align: center;
            max-width: 400px;
            padding: 20px;
            animation: fadeIn 0.3s ease-in-out;
          }
          @keyframes fadeIn {
            from { opacity: 0; transform: translateY(10px); }
            to { opacity: 1; transform: translateY(0); }
          }
          .illustration {
            width: 300px;
            height: 192px;
            margin-bottom: 24px;
          }
          .title {
            font-size: 20px;
            font-weight: 600;
            margin-bottom: 8px;
            color: #1F0974;
          }
          body.vscode-dark .title {
            color: #ffffff;
          }
          .subtitle {
            font-size: 13px;
            color: var(--vscode-descriptionForeground);
            line-height: 1.5;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <!-- Custom Illustration -->
          <svg class="illustration" width="300" height="192" viewBox="0 0 300 192" fill="none" xmlns="http://www.w3.org/2000/svg">
            <ellipse cx="176" cy="69.5" rx="37" ry="37.5" fill="#C1D5FF"/>
            <path d="M208 64C234.51 64 256 85.4903 256 112C256 138.51 234.51 160 208 160C181.49 160 160 138.51 160 112C160 85.4903 181.49 64 208 64ZM224.979 112.683C224.643 111.773 223.357 111.773 223.021 112.683L221.475 116.857C221.369 117.143 221.143 117.369 220.857 117.475L216.683 119.021C215.773 119.357 215.773 120.643 216.683 120.979L220.857 122.525C221.143 122.631 221.369 122.857 221.475 123.143L223.021 127.317C223.357 128.227 224.643 128.227 224.979 127.317L226.525 123.143C226.631 122.857 226.857 122.631 227.143 122.525L231.317 120.979C232.227 120.643 232.227 119.357 231.317 119.021L227.143 117.475C226.857 117.369 226.631 117.143 226.525 116.857L224.979 112.683Z" fill="#DFEAFE"/>
            <ellipse cx="136" cy="125.5" rx="29" ry="29.5" fill="#DFEAFE"/>
            <path d="M124.5 116V142" stroke="#2E52B4"/>
            <path d="M105.5 149V133" stroke="#2E52B4"/>
            <path d="M116.5 130V146" stroke="#2E52B4"/>
            <path d="M153.5 128V160" stroke="#2E52B4"/>
            <path d="M130.5 123V143" stroke="#2E52B4"/>
            <g filter="url(#filter0_ddddii_657_59115)">
            <path d="M154.221 66.6148C152.03 66.6148 149.903 66.8786 147.87 67.3725C147.665 56.6424 138.525 48 127.27 48C117.82 48 109.857 54.1002 107.426 62.4059C104.473 60.9917 101.145 60.1892 97.6241 60.1892C85.4962 60.1892 75.6709 69.606 75.6709 81.2171C75.6709 83.114 75.9345 84.9491 76.4267 86.7C69.4136 87.7382 64 93.5859 64 100.584V101.948C64 109.675 70.603 116 78.6706 116H154.86C155.486 116 156.107 115.955 156.711 115.882C169.776 114.681 180 104.136 180 91.3074C180 77.6704 168.458 66.6148 154.221 66.6148Z" fill="url(#paint0_linear_657_59115)"/>
            </g>
            <path d="M139.5 128V141" stroke="#2E52B4"/>
            <path d="M92.4767 40.3319C92.3129 39.8894 91.6871 39.8894 91.5233 40.3319L90.7424 42.4422C90.691 42.5813 90.5813 42.691 90.4422 42.7424L88.3319 43.5233C87.8894 43.6871 87.8894 44.3129 88.3319 44.4767L90.4422 45.2576C90.5813 45.309 90.691 45.4187 90.7424 45.5578L91.5233 47.6681C91.6871 48.1106 92.3129 48.1106 92.4767 47.6681L93.2576 45.5578C93.309 45.4187 93.4187 45.309 93.5578 45.2576L95.6681 44.4767C96.1106 44.3129 96.1106 43.6871 95.6681 43.5233L93.5578 42.7424C93.4187 42.691 93.309 42.5813 93.2576 42.4422L92.4767 40.3319Z" fill="#2E52B4"/>
            <path d="M56.6982 128.786C56.4581 128.138 55.5419 128.138 55.3018 128.786L53.7568 132.962C53.6206 133.33 53.33 133.621 52.9619 133.757L48.7861 135.302C48.1381 135.542 48.1381 136.458 48.7861 136.698L52.9619 138.243C53.33 138.379 53.6206 138.67 53.7568 139.038L55.3018 143.214C55.5419 143.862 56.4581 143.862 56.6982 143.214L58.2432 139.038C58.3794 138.67 58.67 138.379 59.0381 138.243L63.2139 136.698C63.8619 136.458 63.8619 135.542 63.2139 135.302L59.0381 133.757C58.67 133.621 58.3794 133.33 58.2432 132.962L56.6982 128.786Z" stroke="#7097FF" stroke-width="0.6"/>
            <defs>
            <filter id="filter0_ddddii_657_59115" x="61.9935" y="45.6591" width="147.1" height="96.4248" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
            <feFlood flood-opacity="0" result="BackgroundImageFix"/>
            <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>
            <feOffset dx="1.33764" dy="1.00323"/>
            <feGaussianBlur stdDeviation="1.67205"/>
            <feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.25 0"/>
            <feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_657_59115"/>
            <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>
            <feOffset dx="4.68174" dy="4.01292"/>
            <feGaussianBlur stdDeviation="3.00969"/>
            <feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.21 0"/>
            <feBlend mode="normal" in2="effect1_dropShadow_657_59115" result="effect2_dropShadow_657_59115"/>
            <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>
            <feOffset dx="10.7011" dy="9.02906"/>
            <feGaussianBlur stdDeviation="4.18012"/>
            <feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.13 0"/>
            <feBlend mode="normal" in2="effect2_dropShadow_657_59115" result="effect3_dropShadow_657_59115"/>
            <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>
            <feOffset dx="19.0614" dy="16.0517"/>
            <feGaussianBlur stdDeviation="5.01615"/>
            <feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.04 0"/>
            <feBlend mode="normal" in2="effect3_dropShadow_657_59115" result="effect4_dropShadow_657_59115"/>
            <feBlend mode="normal" in="SourceGraphic" in2="effect4_dropShadow_657_59115" result="shape"/>
            <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>
            <feOffset dx="-1.00323" dy="-1.00323"/>
            <feGaussianBlur stdDeviation="0.501615"/>
            <feComposite in2="hardAlpha" operator="arithmetic" k2="-1" k3="1"/>
            <feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.3 0"/>
            <feBlend mode="normal" in2="shape" result="effect5_innerShadow_657_59115"/>
            <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>
            <feOffset dx="1.00323" dy="1.00323"/>
            <feGaussianBlur stdDeviation="0.501615"/>
            <feComposite in2="hardAlpha" operator="arithmetic" k2="-1" k3="1"/>
            <feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.4 0"/>
            <feBlend mode="normal" in2="effect5_innerShadow_657_59115" result="effect6_innerShadow_657_59115"/>
            </filter>
            <linearGradient id="paint0_linear_657_59115" x1="110" y1="67.5" x2="122" y2="116" gradientUnits="userSpaceOnUse">
            <stop stop-color="#A4BCFF"/>
            <stop offset="1" stop-color="#648EFF"/>
            </linearGradient>
            </defs>
          </svg>
          
          <div class="title">Visualisation not supported</div>
          <div class="subtitle">The selected file type doesn't support visualisation</div>
        </div>
      </body>
      </html>
    `;
  }
}
