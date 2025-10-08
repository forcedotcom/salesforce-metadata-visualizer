import { CustomApplication, AppTab } from '../parser/CustomApplicationParser';

export class AppPreviewGenerator {
  /**
   * Generate HTML for the custom app visualizer
   */
  public generateHTML(app: CustomApplication, fileName: string): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${app.label} - App Visualizer</title>
        <style>
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }

          body {
            font-family: 'Salesforce Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            background-color: #f3f2f2;
            overflow-x: hidden;
          }

          /* Global Header */
          .global-header {
            background-color: #ffffff;
            border-bottom: 1px solid #dddbda;
            box-shadow: 0 2px 2px 0 rgba(0, 0, 0, 0.1);
            height: 48px;
            display: flex;
            align-items: center;
            padding: 0 16px;
            position: sticky;
            top: 0;
            z-index: 1000;
            overflow: hidden;
          }

          .global-header-logo {
            display: flex;
            align-items: center;
            gap: 12px;
            margin-right: 24px;
            min-width: 0;
            flex-shrink: 1;
          }

          .salesforce-logo {
            width: 32px;
            height: 32px;
            min-width: 32px;
            min-height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
          }

          .salesforce-logo img {
            width: 32px;
            height: 32px;
            object-fit: contain;
          }

          .app-launcher {
            display: grid;
            grid-template-columns: repeat(3, 6px);
            gap: 3px;
            cursor: pointer;
            flex-shrink: 0;
          }

          .app-launcher-dot {
            width: 6px;
            height: 6px;
            background-color: #706e6b;
            border-radius: 50%;
          }

          .app-name {
            font-size: 16px;
            font-weight: 400;
            color: #080707;
            margin-left: 12px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            cursor: default;
            min-width: 0;
            flex-shrink: 1;
          }

          .global-header-actions {
            margin-left: auto;
            display: flex;
            gap: 12px;
            align-items: center;
            flex-shrink: 0;
            min-width: 0;
          }

          .search-bar {
            position: relative;
            flex: 0 1 auto;
            max-width: 350px;
            min-width: 120px;
            width: 100%;
          }

          .search-input {
            width: 100%;
            height: 32px;
            padding: 0 32px 0 36px;
            border: 1px solid #dddbda;
            border-radius: 4px;
            background-color: #f3f2f2;
            font-size: 13px;
            outline: none;
          }

          .search-input:focus {
            background-color: #ffffff;
            border-color: #1589ee;
          }

          .search-icon {
            position: absolute;
            left: 12px;
            top: 50%;
            transform: translateY(-50%);
            color: #706e6b;
          }

          .header-icons {
            display: flex;
            gap: 8px;
            align-items: center;
            flex-shrink: 0;
          }

          .icon-button {
            width: 32px;
            height: 32px;
            border: none;
            background: transparent;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 4px;
            color: #706e6b;
            font-size: 16px;
          }

          .icon-button:hover {
            background-color: #f3f2f2;
          }

          /* Navigation Bar */
          .nav-bar {
            background-color: #ffffff;
            border-bottom: 1px solid #dddbda;
            display: flex;
            align-items: center;
            padding: 0;
            overflow-x: auto;
            overflow-y: hidden;
          }

          .nav-tabs {
            display: flex;
            height: 100%;
            margin: 0;
            padding: 0;
            list-style: none;
          }

          .nav-tab {
            position: relative;
            cursor: pointer;
            padding: 0 24px;
            height: 42px;
            display: flex;
            align-items: center;
            font-size: 13px;
            color: #3e3e3c;
            border-bottom: 2px solid transparent;
            white-space: nowrap;
            transition: all 0.2s ease;
          }

          .nav-tab:hover {
            background-color: #f3f2f2;
          }

          .nav-tab.active {
            color: #0176d3;
            border-bottom-color: #0176d3;
            font-weight: 600;
            background-color: transparent;
          }

          .nav-tab.active:after {
            content: '';
            position: absolute;
            bottom: -1px;
            left: 0;
            right: 0;
            height: 3px;
            background-color: #0176d3;
          }

          /* Main Content Area */
          .main-content {
            padding: 24px;
            max-width: 1600px;
            margin: 0 auto;
          }

          .content-header {
            margin-bottom: 24px;
          }

          .content-title {
            font-size: 18px;
            font-weight: 700;
            color: #080707;
            margin-bottom: 8px;
          }

          .content-description {
            font-size: 13px;
            color: #706e6b;
            line-height: 1.5;
          }

          /* Tab Content */
          .tab-content {
            display: none;
            animation: fadeIn 0.3s ease-in;
          }

          .tab-content.active {
            display: block;
          }

          @keyframes fadeIn {
            from {
              opacity: 0;
              transform: translateY(10px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }

          .placeholder-content {
            background: white;
            border: 1px solid #dddbda;
            border-radius: 4px;
            padding: 48px;
            text-align: center;
            color: #706e6b;
          }

          .placeholder-icon {
            font-size: 64px;
            margin-bottom: 16px;
            opacity: 0.5;
          }

          .placeholder-text {
            font-size: 14px;
          }

          /* Info Banner */
          .info-banner {
            background-color: #032d60;
            color: #ffffff;
            padding: 12px 24px;
            text-align: center;
            font-size: 12px;
            border-bottom: 1px solid #0176d3;
          }

          .info-banner strong {
            font-weight: 600;
          }

          /* Home Page Layout */
          .home-layout {
            display: grid;
            grid-template-columns: 1fr 2fr 1fr;
            gap: 16px;
            max-width: 1600px;
            margin: 0 auto;
          }

          .home-card {
            background: white;
            border: 1px solid #dddbda;
            border-radius: 4px;
            padding: 0;
            overflow: hidden;
          }

          .card-header {
            padding: 16px;
            border-bottom: 1px solid #dddbda;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }

          .card-title {
            font-size: 14px;
            font-weight: 700;
            color: #080707;
          }

          .card-body {
            padding: 24px;
            text-align: center;
          }

          .card-illustration {
            margin: 0 auto 16px;
            max-width: 300px;
          }

          .card-message {
            font-size: 14px;
            color: #706e6b;
            line-height: 1.5;
            margin-bottom: 16px;
          }

          .card-link {
            color: #0176d3;
            text-decoration: none;
            font-size: 13px;
            font-weight: 600;
          }

          .card-link:hover {
            text-decoration: underline;
          }

          .home-middle {
            grid-column: 2;
          }

          .recent-records-list {
            padding: 0;
            margin: 0;
            list-style: none;
          }

          .recent-record-item {
            padding: 12px 16px;
            border-bottom: 1px solid #f3f2f2;
            display: flex;
            align-items: center;
            gap: 12px;
          }

          .recent-record-item:last-child {
            border-bottom: none;
          }

          .record-icon {
            width: 32px;
            height: 32px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            font-size: 16px;
            background: #f3f2f2;
            color: #706e6b;
          }

          .record-name {
            font-size: 13px;
            color: #0176d3;
            text-decoration: none;
          }

          .record-name:hover {
            text-decoration: underline;
          }

          .empty-message {
            padding: 24px;
            text-align: center;
            color: #706e6b;
            font-size: 13px;
          }

          /* Scrollbar Styling */
          ::-webkit-scrollbar {
            height: 8px;
          }

          ::-webkit-scrollbar-track {
            background: #f1f1f1;
          }

          ::-webkit-scrollbar-thumb {
            background: #c9c7c5;
            border-radius: 4px;
          }

          ::-webkit-scrollbar-thumb:hover {
            background: #706e6b;
          }
        </style>
      </head>
      <body>
        <!-- Info Banner -->
        <div class="info-banner">
          <strong>App Preview:</strong> ${fileName} • This is a visualization of your Salesforce custom app metadata
        </div>

        <!-- Global Header -->
        <div class="global-header">
          <div class="global-header-logo">
            <div class="app-launcher">
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
            </div>
            <div class="salesforce-logo">
              <img src="https://a.sfdcstatic.com/shared/images/c360-nav/salesforce-no-type-logo.svg" alt="Salesforce" />
            </div>
            <span class="app-name" title="${app.label}">${app.label}</span>
          </div>

          <div class="global-header-actions">
            <div class="search-bar">
              <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/>
              </svg>
              <input type="text" class="search-input" placeholder="Search..." />
            </div>
            <div class="header-icons">
              <button class="icon-button">➕</button>
              <button class="icon-button">❓</button>
              <button class="icon-button">🔔</button>
              <button class="icon-button">⚙️</button>
              <button class="icon-button">👤</button>
            </div>
          </div>
        </div>

        <!-- Navigation Bar with Tabs -->
        <nav class="nav-bar">
          <ul class="nav-tabs">
            ${this.generateTabsHTML(app.tabs)}
          </ul>
        </nav>

        <!-- Main Content -->
        <div class="main-content">
          ${this.generateTabContentsHTML(app)}
        </div>

        <script>
          // Tab switching functionality
          const tabs = document.querySelectorAll('.nav-tab');
          const tabContents = document.querySelectorAll('.tab-content');

          tabs.forEach((tab, index) => {
            tab.addEventListener('click', () => {
              // Remove active class from all tabs and contents
              tabs.forEach(t => t.classList.remove('active'));
              tabContents.forEach(c => c.classList.remove('active'));

              // Add active class to clicked tab and corresponding content
              tab.classList.add('active');
              tabContents[index].classList.add('active');
            });
          });
        </script>
      </body>
      </html>
    `;
  }

  /**
   * Generate HTML for navigation tabs
   */
  private generateTabsHTML(tabs: AppTab[]): string {
    return tabs
      .map((tab, index) => {
        const activeClass = index === 0 ? 'active' : '';
        return `<li class="nav-tab ${activeClass}" data-tab="${index}">${tab.displayName}</li>`;
      })
      .join('');
  }

  /**
   * Generate HTML for tab contents
   */
  private generateTabContentsHTML(app: CustomApplication): string {
    return app.tabs
      .map((tab, index) => {
        const activeClass = index === 0 ? 'active' : '';
        const content = this.getTabContentHTML(tab, app);
        
        return `
          <div class="tab-content ${activeClass}">
            ${content}
          </div>
        `;
      })
      .join('');
  }

  /**
   * Generate content for individual tab
   */
  private getTabContentHTML(tab: AppTab, app: CustomApplication): string {
    // For standard home tab, show home page layout
    if (tab.name === 'standard-home') {
      return `
        <div class="home-layout">
          <!-- Left Column -->
          <div>
            <!-- Recent Items Card -->
            <div class="home-card" style="margin-bottom: 16px;">
              <div class="card-header">
                <span class="card-title">Recent Items (0)</span>
              </div>
            </div>

            <!-- Today's Tasks Card -->
            <div class="home-card" style="margin-bottom: 16px;">
              <div class="card-header">
                <span class="card-title">Today's Tasks</span>
              </div>
              <div class="card-body">
                <div class="card-illustration">
                  <svg viewBox="0 0 380 200" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                      <linearGradient id="skyGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" style="stop-color:#B3E5FC;stop-opacity:0.3" />
                        <stop offset="100%" style="stop-color:#E1F5FE;stop-opacity:0.1" />
                      </linearGradient>
                    </defs>
                    <rect width="380" height="200" fill="url(#skyGradient)"/>
                    <path d="M0 140 Q50 130 100 135 T200 140 T300 135 T380 140 L380 200 L0 200 Z" fill="#B3E5FC" opacity="0.2"/>
                    <circle cx="320" cy="40" r="25" fill="#81D4FA" opacity="0.4"/>
                    <circle cx="320" cy="40" r="18" fill="#4FC3F7" opacity="0.3"/>
                    <path d="M40 160 L40 120 L60 120 L60 160" fill="#64B5F6" opacity="0.6"/>
                    <path d="M45 140 L55 140 L50 135 Z" fill="#42A5F5"/>
                    <rect x="70" y="130" width="30" height="30" fill="#81D4FA" opacity="0.5"/>
                    <circle cx="85" cy="135" r="8" fill="#4FC3F7"/>
                    <path d="M120 160 L140 120 L160 160" fill="#90CAF9" opacity="0.6"/>
                    <circle cx="200" cy="100" r="15" fill="#64B5F6" opacity="0.4"/>
                    <path d="M240 160 L240 130 Q240 120 250 120 L260 120 L260 160" fill="#81D4FA" opacity="0.5"/>
                  </svg>
                </div>
                <p class="card-message">Nothing due today. Be a go-getter, and check back soon.</p>
                <a href="#" class="card-link">View All</a>
              </div>
            </div>

            <!-- Today's Events Card -->
            <div class="home-card">
              <div class="card-header">
                <span class="card-title">Today's Events</span>
              </div>
              <div class="card-body">
                <div class="card-illustration">
                  <svg viewBox="0 0 380 200" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                      <linearGradient id="skyGradient2" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" style="stop-color:#B3E5FC;stop-opacity:0.3" />
                        <stop offset="100%" style="stop-color:#E1F5FE;stop-opacity:0.1" />
                      </linearGradient>
                    </defs>
                    <rect width="380" height="200" fill="url(#skyGradient2)"/>
                    <path d="M0 150 Q50 145 100 148 T200 150 T300 145 T380 150 L380 200 L0 200 Z" fill="#B3E5FC" opacity="0.2"/>
                    <circle cx="200" cy="50" r="30" fill="#81D4FA" opacity="0.3"/>
                    <circle cx="200" cy="50" r="20" fill="#4FC3F7" opacity="0.2"/>
                    <circle cx="200" cy="50" r="10" fill="#29B6F6" opacity="0.3"/>
                    <path d="M60 180 L70 140 L80 150 L90 130 L100 180" fill="#90CAF9" opacity="0.5"/>
                    <path d="M280 180 L290 150 L300 160 L310 145 L320 180" fill="#90CAF9" opacity="0.5"/>
                    <path d="M140 180 L140 160 L145 155 L150 160 L150 180" fill="#64B5F6" opacity="0.6"/>
                    <path d="M240 180 L240 155 L245 150 L250 155 L250 180" fill="#64B5F6" opacity="0.6"/>
                  </svg>
                </div>
                <p class="card-message">Looks like you're free and clear the rest of the day.</p>
                <a href="#" class="card-link">View Calendar</a>
              </div>
            </div>
          </div>

          <!-- Middle Column -->
          <div class="home-middle">
            <div class="home-card">
              <div class="card-header">
                <span class="card-title">All</span>
                <a href="#" class="card-link">More</a>
              </div>
              <div class="card-body">
                <div style="display: flex; align-items: center; gap: 12px; justify-content: center;">
                  <div style="width: 48px; height: 48px; background: #78C540; border-radius: 50%; display: flex; align-items: center; justify-content: center;">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                    </svg>
                  </div>
                  <div style="text-align: left; flex: 1;">
                    <div style="font-weight: 600; font-size: 14px; color: #080707;">All</div>
                    <div style="font-size: 13px; color: #706e6b;">0 items, sorted by Name</div>
                  </div>
                </div>
                <p style="margin-top: 24px; color: #706e6b; font-size: 13px;">There's nothing in All yet.<br>When records are added to this list view, you'll see them here.</p>
              </div>
            </div>
          </div>

          <!-- Right Column -->
          <div>
            <div class="home-card">
              <div class="card-header">
                <span class="card-title">Recent Records</span>
                <a href="#" class="card-link">View All</a>
              </div>
              <div class="empty-message">
                No recent records. Check back later.
              </div>
            </div>
          </div>
        </div>
      `;
    }

    // For object tabs
    if (tab.objectName) {
      return `
        <div class="content-header">
          <h1 class="content-title">${tab.displayName}</h1>
          <p class="content-description">Object: ${tab.objectName}</p>
        </div>
        <div class="placeholder-content">
          <div class="placeholder-icon">📋</div>
          <p class="placeholder-text">List view for ${tab.displayName} would appear here</p>
        </div>
      `;
    }

    // Default content
    return `
      <div class="content-header">
        <h1 class="content-title">${tab.displayName}</h1>
      </div>
      <div class="placeholder-content">
        <div class="placeholder-icon">📄</div>
        <p class="placeholder-text">Tab content would appear here</p>
      </div>
    `;
  }
}

