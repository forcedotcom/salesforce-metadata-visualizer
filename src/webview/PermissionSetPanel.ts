import { PermissionSet, ObjectPermission, FieldPermission } from '../parser/PermissionSetParser';

/**
 * Permission Set Panel - Generates Permission Set visualizations
 * This class is responsible for generating permission set-specific HTML content
 * with the same modern styling as ERD panels
 */
export class PermissionSetPanel {
  constructor() {}

  /**
   * Generate Permission Set view HTML
   * @param permSet The permission set to visualize
   * @param filePath The file path for saving edits
   * @returns HTML string for the permission set visualization
   */
  public generatePermissionSetView(permSet: PermissionSet, filePath?: string): string {
    return this.generateHTML(permSet, filePath);
  }

  /**
   * Generate permission icon based on access level
   */
  private getPermissionIcon(hasPermission: boolean): string {
    return hasPermission 
      ? '<span class="icon-check">✓</span>' 
      : '<span class="icon-cross">✗</span>';
  }

  /**
   * Generate access level badge
   */
  private getAccessBadge(level: string, enabled: boolean): string {
    const badgeClass = enabled ? 'badge-enabled' : 'badge-disabled';
    return `<span class="access-badge ${badgeClass}">${level}</span>`;
  }

  /**
   * Generate Object Permissions section
   */
  private generateObjectPermissionsSection(permissions: ObjectPermission[]): string {
    if (permissions.length === 0) {
      return `
        <div class="section object-section">
          <div class="section-title">
            <span class="section-icon">🗂️</span>
            Object Permissions
            <span class="count-badge">0</span>
          </div>
          <div class="empty-section">No object permissions defined</div>
        </div>
      `;
    }

    const permissionsHTML = permissions.map(perm => `
      <div class="permission-card object-permission">
        <div class="card-header">
          <h3 class="object-name">${perm.object}</h3>
        </div>
        <div class="card-body">
          <div class="permission-grid">
            <div class="permission-item">
              ${this.getPermissionIcon(perm.allowRead)}
              <span class="permission-label">Read</span>
            </div>
            <div class="permission-item">
              ${this.getPermissionIcon(perm.allowCreate)}
              <span class="permission-label">Create</span>
            </div>
            <div class="permission-item">
              ${this.getPermissionIcon(perm.allowEdit)}
              <span class="permission-label">Edit</span>
            </div>
            <div class="permission-item">
              ${this.getPermissionIcon(perm.allowDelete)}
              <span class="permission-label">Delete</span>
            </div>
            <div class="permission-item">
              ${this.getPermissionIcon(perm.viewAllRecords)}
              <span class="permission-label">View All</span>
            </div>
            <div class="permission-item">
              ${this.getPermissionIcon(perm.modifyAllRecords)}
              <span class="permission-label">Modify All</span>
            </div>
          </div>
        </div>
      </div>
    `).join('');

    return `
      <div class="section object-section">
        <div class="section-title">
          <span class="section-icon">🗂️</span>
          Object Permissions
          <span class="count-badge">${permissions.length}</span>
        </div>
        <div class="permissions-container">
          ${permissionsHTML}
        </div>
      </div>
    `;
  }

  /**
   * Generate Field Permissions section (grouped by object)
   */
  private generateFieldPermissionsSection(permSet: PermissionSet): string {
    if (permSet.fieldPermissions.length === 0) {
      return `
        <div class="section field-section">
          <div class="section-title">
            <span class="section-icon">📋</span>
            Field Permissions
            <span class="count-badge">0</span>
          </div>
          <div class="empty-section">No field permissions defined</div>
        </div>
      `;
    }

    // Group by object
    const grouped = new Map<string, FieldPermission[]>();
    permSet.fieldPermissions.forEach(field => {
      const objectName = field.objectName || 'Unknown';
      if (!grouped.has(objectName)) {
        grouped.set(objectName, []);
      }
      grouped.get(objectName)!.push(field);
    });

    let fieldsHTML = '';
    grouped.forEach((fields, objectName) => {
      const fieldItems = fields.map(field => `
        <div class="field-permission-row">
          <div class="field-name-col">
            <span class="field-name">${field.fieldName || field.field}</span>
          </div>
          <div class="field-access-col">
            ${this.getAccessBadge('Read', field.readable)}
            ${this.getAccessBadge('Edit', field.editable)}
          </div>
        </div>
      `).join('');

      fieldsHTML += `
        <div class="permission-card field-permission">
          <div class="card-header">
            <h3 class="object-name">${objectName}</h3>
            <span class="field-count">${fields.length} fields</span>
          </div>
          <div class="card-body">
            <div class="field-permissions-list">
              ${fieldItems}
            </div>
          </div>
        </div>
      `;
    });

    return `
      <div class="section field-section">
        <div class="section-title">
          <span class="section-icon">📋</span>
          Field Permissions
          <span class="count-badge">${permSet.fieldPermissions.length}</span>
        </div>
        <div class="permissions-container">
          ${fieldsHTML}
        </div>
      </div>
    `;
  }

  /**
   * Generate Flow Accesses section
   */
  private generateFlowAccessesSection(flows: any[]): string {
    if (flows.length === 0) {
      return '';
    }

    const flowsHTML = flows.map(flow => `
      <div class="permission-card flow-access">
        <div class="card-body">
          <div class="flow-info">
            <span class="flow-icon">⚡</span>
            <span class="flow-name">${flow.flow}</span>
            ${this.getAccessBadge('Enabled', flow.enabled)}
          </div>
        </div>
      </div>
    `).join('');

    return `
      <div class="section flow-section">
        <div class="section-title">
          <span class="section-icon">⚡</span>
          Flow Accesses
          <span class="count-badge">${flows.length}</span>
        </div>
        <div class="permissions-container">
          ${flowsHTML}
        </div>
      </div>
    `;
  }

  /**
   * Generate User Permissions section
   */
  private generateUserPermissionsSection(userPerms: any[]): string {
    if (userPerms.length === 0) {
      return '';
    }

    const userPermsHTML = userPerms.map(perm => `
      <div class="permission-card user-permission">
        <div class="card-body">
          <div class="user-perm-info">
            <span class="user-perm-icon">👤</span>
            <span class="user-perm-name">${perm.name}</span>
            ${this.getAccessBadge('Enabled', perm.enabled)}
          </div>
        </div>
      </div>
    `).join('');

    return `
      <div class="section user-section">
        <div class="section-title">
          <span class="section-icon">👤</span>
          User Permissions
          <span class="count-badge">${userPerms.length}</span>
        </div>
        <div class="permissions-container">
          ${userPermsHTML}
        </div>
      </div>
    `;
  }

  /**
   * Generate complete HTML with modern styling and edit controls
   */
  private generateHTML(permSet: PermissionSet, filePath?: string): string {
    const totalPermissions = 
      permSet.objectPermissions.length + 
      permSet.fieldPermissions.length + 
      permSet.flowAccesses.length +
      permSet.userPermissions.length;
    
    // Serialize permission set data for JavaScript
    const permSetData = JSON.stringify(permSet).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Permission Set Visualizer - ${permSet.label}</title>
        <style>
          * {
            box-sizing: border-box;
          }

          html, body {
            margin: 0;
            padding: 0;
            width: 100%;
            height: 100%;
            overflow-x: hidden;
          }

          body {
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
            color: #e0e0e0;
            font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
          }

          #main-container {
            max-width: 1400px;
            margin: 0 auto;
            padding: 20px 15px;
          }

          /* Header Section */
          .header {
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.12) 0%, rgba(6, 182, 212, 0.12) 100%);
            backdrop-filter: blur(20px);
            border: 1px solid rgba(34, 211, 238, 0.3);
            border-radius: 12px;
            padding: 20px 25px;
            margin-bottom: 20px;
            box-shadow: 0 4px 16px rgba(34, 211, 238, 0.15);
          }

          .header-top {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 6px;
          }

          .header-title {
            font-size: 22px;
            font-weight: 700;
            color: #22d3ee;
            margin: 0;
            display: flex;
            align-items: center;
            gap: 10px;
          }

          .edit-mode-btn {
            position: relative;
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.15) 0%, rgba(6, 182, 212, 0.15) 100%);
            color: #22d3ee;
            border: 2px solid #22d3ee;
            padding: 8px 18px;
            border-radius: 8px;
            font-size: 13px;
            font-weight: 700;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 8px;
            transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
            box-shadow: 0 4px 15px rgba(34, 211, 238, 0.2);
            text-transform: uppercase;
            letter-spacing: 0.5px;
            overflow: hidden;
          }

          .edit-mode-btn::before {
            content: '';
            position: absolute;
            top: 0;
            left: -100%;
            width: 100%;
            height: 100%;
            background: linear-gradient(90deg, transparent, rgba(34, 211, 238, 0.3), transparent);
            transition: left 0.5s ease;
          }

          .edit-mode-btn:hover::before {
            left: 100%;
          }

          .edit-mode-btn:hover {
            transform: translateY(-3px) scale(1.05);
            box-shadow: 0 8px 25px rgba(34, 211, 238, 0.4);
            border-color: #67e8f9;
            color: #67e8f9;
          }

          .edit-mode-btn:active {
            transform: translateY(-1px) scale(1.02);
          }

          .edit-mode-btn.active {
            background: linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(5, 150, 105, 0.2) 100%);
            border: 2px solid #10b981;
            color: #10b981;
            box-shadow: 0 4px 15px rgba(16, 185, 129, 0.3);
            animation: pulse 2s infinite;
          }

          .edit-mode-btn.active::before {
            background: linear-gradient(90deg, transparent, rgba(16, 185, 129, 0.4), transparent);
          }

          .edit-mode-btn.active:hover {
            border-color: #34d399;
            color: #34d399;
            box-shadow: 0 8px 25px rgba(16, 185, 129, 0.5);
            transform: translateY(-3px) scale(1.05);
          }

          @keyframes pulse {
            0%, 100% {
              box-shadow: 0 4px 15px rgba(16, 185, 129, 0.3);
            }
            50% {
              box-shadow: 0 4px 25px rgba(16, 185, 129, 0.6);
            }
          }

          .edit-icon {
            font-size: 16px;
            animation: iconBounce 0.5s ease;
          }

          @keyframes iconBounce {
            0%, 100% {
              transform: scale(1);
            }
            50% {
              transform: scale(1.2);
            }
          }

          .edit-mode-btn.active .edit-icon {
            animation: iconPulse 1.5s infinite;
          }

          @keyframes iconPulse {
            0%, 100% {
              transform: scale(1);
            }
            50% {
              transform: scale(1.15);
            }
          }

          .header-icon {
            font-size: 24px;
          }

          .header-label {
            font-size: 14px;
            color: #9e9e9e;
            margin: 0 0 10px 0;
            font-style: italic;
          }

          .header-description {
            font-size: 13px;
            color: #b0b0b0;
            line-height: 1.5;
            margin: 10px 0 0 0;
            padding: 10px 12px;
            background: rgba(0, 0, 0, 0.2);
            border-left: 3px solid #22d3ee;
            border-radius: 4px;
          }

          .header-description-wrapper {
            margin-top: 10px;
          }

          .editable-label,
          .editable-description {
            outline: none;
            transition: all 0.3s ease;
            border-radius: 4px;
          }

          .editable-label {
            display: inline-block;
            padding: 2px 6px;
          }

          .editable-description {
            color: #b0b0b0;
            font-size: 13px;
            line-height: 1.5;
            padding: 10px 12px;
            background: rgba(0, 0, 0, 0.2);
            border-left: 3px solid #22d3ee;
            border-radius: 4px;
            font-style: italic;
            min-height: 40px;
          }

          body.edit-mode .editable-label[contenteditable="true"],
          body.edit-mode .editable-description[contenteditable="true"] {
            background: rgba(34, 211, 238, 0.1);
            border: 1px solid rgba(34, 211, 238, 0.3);
            border-left: 3px solid #22d3ee;
            cursor: text;
          }

          body.edit-mode .editable-label[contenteditable="true"]:hover,
          body.edit-mode .editable-description[contenteditable="true"]:hover {
            background: rgba(34, 211, 238, 0.15);
            border-color: rgba(34, 211, 238, 0.5);
            border-left-color: #22d3ee;
          }

          body.edit-mode .editable-label[contenteditable="true"]:focus,
          body.edit-mode .editable-description[contenteditable="true"]:focus {
            background: rgba(34, 211, 238, 0.2);
            border-color: #22d3ee;
            box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.1);
          }

          .header-meta {
            display: flex;
            gap: 12px;
            margin-top: 12px;
            flex-wrap: wrap;
          }

          .meta-item {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 6px 12px;
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-radius: 6px;
            font-size: 12px;
          }

          .meta-item-label {
            color: #9e9e9e;
            font-weight: 500;
          }

          .meta-item-value {
            color: #67e8f9;
            font-weight: 600;
          }

          /* Section Styling - Cyan/Sky Blue Theme */
          .section {
            margin-bottom: 30px;
            background: rgba(34, 211, 238, 0.06);
            border: 1px solid rgba(34, 211, 238, 0.25);
            border-radius: 10px;
            padding: 0;
            overflow: hidden;
            transition: all 0.3s ease;
          }

          .section:hover {
            border-color: rgba(34, 211, 238, 0.4);
            box-shadow: 0 2px 8px rgba(34, 211, 238, 0.2);
          }

          .section-title {
            font-size: 18px;
            font-weight: 600;
            color: #e0e0e0;
            margin: 0;
            padding: 12px 18px;
            background: linear-gradient(90deg, rgba(34, 211, 238, 0.25) 0%, rgba(34, 211, 238, 0.08) 100%);
            border-bottom: 1px solid rgba(34, 211, 238, 0.25);
            display: flex;
            align-items: center;
            gap: 10px;
          }

          .section-icon {
            font-size: 20px;
          }

          .count-badge {
            margin-left: auto;
            background: linear-gradient(135deg, #22d3ee 0%, #06b6d4 100%);
            color: white;
            padding: 3px 10px;
            border-radius: 16px;
            font-size: 12px;
            font-weight: 600;
            box-shadow: 0 2px 6px rgba(34, 211, 238, 0.4);
          }

          /* Permission Cards */
          .permissions-container {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
            gap: 15px;
            padding: 18px;
          }

          .permission-card {
            background: rgba(255, 255, 255, 0.05);
            backdrop-filter: blur(20px);
            border: 1px solid rgba(34, 211, 238, 0.2);
            border-radius: 10px;
            transition: all 0.3s ease;
            overflow: hidden;
            box-shadow: 0 3px 12px rgba(0, 0, 0, 0.3);
          }

          .permission-card:hover {
            border-color: rgba(34, 211, 238, 0.45);
            box-shadow: 0 4px 16px rgba(34, 211, 238, 0.3);
            transform: translateY(-1px);
          }

          .card-header {
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.12) 0%, rgba(6, 182, 212, 0.12) 100%);
            padding: 10px 15px;
            border-bottom: 1px solid rgba(34, 211, 238, 0.2);
            display: flex;
            justify-content: space-between;
            align-items: center;
          }

          .object-name {
            font-size: 15px;
            font-weight: 600;
            color: #22d3ee;
            margin: 0;
          }

          .field-count {
            font-size: 11px;
            color: #9e9e9e;
            font-weight: 500;
          }

          .card-body {
            padding: 12px 15px;
          }

          /* Permission Grid (for CRUD operations) */
          .permission-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 10px;
          }

          .permission-item {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 8px 10px;
            background: rgba(255, 255, 255, 0.03);
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 6px;
            transition: all 0.2s ease;
          }

          .permission-item:hover {
            background: rgba(255, 255, 255, 0.08);
            border-color: rgba(34, 211, 238, 0.35);
          }

          body.edit-mode .permission-item {
            cursor: pointer;
            position: relative;
            border: 2px solid rgba(34, 211, 238, 0.3);
          }

          body.edit-mode .permission-item::after {
            content: '✎';
            position: absolute;
            top: 2px;
            right: 4px;
            font-size: 10px;
            color: rgba(34, 211, 238, 0.6);
            opacity: 0;
            transition: opacity 0.2s ease;
          }

          body.edit-mode .permission-item:hover {
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.2), rgba(6, 182, 212, 0.15));
            border-color: rgba(34, 211, 238, 0.7);
            transform: scale(1.05);
            box-shadow: 0 0 15px rgba(34, 211, 238, 0.4);
          }

          body.edit-mode .permission-item:hover::after {
            opacity: 1;
          }

          body.edit-mode .permission-item:active {
            transform: scale(0.98);
          }

          .permission-label {
            font-size: 12px;
            color: #b0b0b0;
            font-weight: 500;
          }

          .icon-check {
            color: #4caf50;
            font-size: 15px;
            font-weight: bold;
          }

          .icon-cross {
            color: #f44336;
            font-size: 15px;
            font-weight: bold;
          }

          /* Field Permissions List */
          .field-permissions-list {
            display: flex;
            flex-direction: column;
            gap: 6px;
          }

          .field-permission-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 8px 10px;
            background: rgba(255, 255, 255, 0.03);
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 5px;
            transition: all 0.2s ease;
          }

          .field-permission-row:hover {
            background: rgba(255, 255, 255, 0.08);
            border-color: rgba(34, 211, 238, 0.35);
          }

          body.edit-mode .field-permission-row {
            cursor: pointer;
            border: 2px solid rgba(34, 211, 238, 0.3);
          }

          body.edit-mode .field-permission-row:hover {
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.2), rgba(6, 182, 212, 0.15));
            border-color: rgba(34, 211, 238, 0.7);
            box-shadow: 0 0 15px rgba(34, 211, 238, 0.4);
          }

          body.edit-mode .access-badge {
            cursor: pointer;
            transition: all 0.2s ease;
          }

          body.edit-mode .access-badge:hover {
            transform: scale(1.1);
            box-shadow: 0 0 10px rgba(34, 211, 238, 0.5);
          }

          body.edit-mode .access-badge::before {
            content: '✎';
            margin-right: 4px;
            font-size: 10px;
          }

          .field-name-col {
            flex: 1;
          }

          .field-name {
            font-size: 12px;
            color: #e0e0e0;
            font-weight: 500;
          }

          .field-access-col {
            display: flex;
            gap: 6px;
          }

          /* Access Badges */
          .access-badge {
            padding: 3px 8px;
            border-radius: 4px;
            font-size: 10px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }

          .badge-enabled {
            background: linear-gradient(135deg, #4caf50 0%, #66bb6a 100%);
            color: white;
            box-shadow: 0 1px 4px rgba(76, 175, 80, 0.3);
          }

          .badge-disabled {
            background: rgba(244, 67, 54, 0.2);
            color: #f44336;
            border: 1px solid rgba(244, 67, 54, 0.3);
          }

          body.edit-mode .permission-card {
            border: 2px solid rgba(34, 211, 238, 0.4);
            box-shadow: 0 0 20px rgba(34, 211, 238, 0.2);
          }

          body.edit-mode .card-header {
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.18) 0%, rgba(6, 182, 212, 0.18) 100%);
            border-bottom: 2px solid rgba(34, 211, 238, 0.4);
          }

          .edit-hint {
            position: absolute;
            top: 100%;
            right: 0;
            margin-top: 8px;
            background: linear-gradient(135deg, rgba(251, 191, 36, 0.95), rgba(245, 158, 11, 0.95));
            color: #78350f;
            padding: 6px 12px;
            border-radius: 6px;
            font-size: 11px;
            font-weight: 600;
            box-shadow: 0 4px 12px rgba(251, 191, 36, 0.4);
            z-index: 999;
            animation: slideDown 0.3s ease;
            white-space: nowrap;
            border: 1px solid rgba(251, 191, 36, 0.6);
          }

          .header-top {
            position: relative;
          }

          @keyframes slideDown {
            0% {
              transform: translateY(-10px);
              opacity: 0;
            }
            100% {
              transform: translateY(0);
              opacity: 1;
            }
          }
          
          .edit-hint.fade-out {
            animation: slideUp 0.3s ease;
          }
          
          @keyframes slideUp {
            0% {
              transform: translateY(0);
              opacity: 1;
            }
            100% {
              transform: translateY(-10px);
              opacity: 0;
            }
          }

          /* Change Confirmation Modal */
          .confirmation-overlay {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.7);
            backdrop-filter: blur(5px);
            z-index: 1000;
            display: flex;
            align-items: center;
            justify-content: center;
            animation: fadeIn 0.3s ease;
          }

          @keyframes fadeIn {
            from {
              opacity: 0;
            }
            to {
              opacity: 1;
            }
          }

          .confirmation-modal {
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
            border: 2px solid rgba(34, 211, 238, 0.5);
            border-radius: 16px;
            padding: 24px;
            max-width: 600px;
            max-height: 80vh;
            overflow-y: auto;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
            animation: modalSlideIn 0.4s cubic-bezier(0.68, -0.55, 0.265, 1.55);
          }

          @keyframes modalSlideIn {
            0% {
              transform: scale(0.7) translateY(-50px);
              opacity: 0;
            }
            100% {
              transform: scale(1) translateY(0);
              opacity: 1;
            }
          }

          .confirmation-modal h3 {
            color: #22d3ee;
            font-size: 16px;
            margin: 0 0 16px 0;
            display: flex;
            align-items: center;
            gap: 8px;
          }

          .changes-list {
            background: rgba(34, 211, 238, 0.05);
            border: 1px solid rgba(34, 211, 238, 0.2);
            border-radius: 8px;
            padding: 16px;
            margin-bottom: 20px;
            max-height: 400px;
            overflow-y: auto;
          }

          .change-item {
            background: rgba(255, 255, 255, 0.03);
            border-left: 3px solid #22d3ee;
            padding: 10px 12px;
            margin-bottom: 10px;
            border-radius: 4px;
            font-size: 13px;
            line-height: 1.6;
          }

          .change-item:last-child {
            margin-bottom: 0;
          }

          .change-item .object-name {
            color: #22d3ee;
            font-weight: 600;
          }

          .change-item .field-name {
            color: #67e8f9;
            font-weight: 600;
          }

          .change-item .permission-change {
            color: #e0e0e0;
          }

          .change-item .permission-value {
            color: #10b981;
            font-weight: 600;
          }

          .change-item .permission-value.disabled {
            color: #f43f5e;
          }

          .modal-buttons {
            display: flex;
            gap: 12px;
            justify-content: flex-end;
          }

          .modal-btn {
            padding: 8px 20px;
            border-radius: 7px;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.3s ease;
            border: 2px solid;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }

          .modal-btn-cancel {
            background: rgba(244, 63, 94, 0.1);
            border-color: #f43f5e;
            color: #f43f5e;
          }

          .modal-btn-cancel:hover {
            background: rgba(244, 63, 94, 0.2);
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(244, 63, 94, 0.4);
          }

          .modal-btn-confirm {
            background: linear-gradient(135deg, #10b981 0%, #059669 100%);
            border-color: #10b981;
            color: white;
          }

          .modal-btn-confirm:hover {
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(16, 185, 129, 0.5);
          }

          .changes-list::-webkit-scrollbar {
            width: 8px;
          }

          .changes-list::-webkit-scrollbar-track {
            background: rgba(255, 255, 255, 0.05);
            border-radius: 4px;
          }

          .changes-list::-webkit-scrollbar-thumb {
            background: rgba(34, 211, 238, 0.5);
            border-radius: 4px;
          }

          .changes-list::-webkit-scrollbar-thumb:hover {
            background: rgba(34, 211, 238, 0.7);
          }

          /* Flow Access Card */
          .flow-info,
          .user-perm-info {
            display: flex;
            align-items: center;
            gap: 10px;
          }

          .flow-icon,
          .user-perm-icon {
            font-size: 20px;
          }

          .flow-name,
          .user-perm-name {
            flex: 1;
            font-size: 13px;
            color: #e0e0e0;
            font-weight: 500;
          }

          /* Empty State */
          .empty-section {
            text-align: center;
            padding: 40px 20px;
            color: #757575;
            font-size: 14px;
            background: rgba(255, 255, 255, 0.03);
            border: 2px dashed rgba(255, 255, 255, 0.1);
            border-radius: 10px;
            margin: 18px;
          }

          /* Scrollbar Styling */
          ::-webkit-scrollbar {
            width: 10px;
            height: 10px;
          }

          ::-webkit-scrollbar-track {
            background: rgba(255, 255, 255, 0.05);
            border-radius: 5px;
          }

          ::-webkit-scrollbar-thumb {
            background: linear-gradient(135deg, #22d3ee 0%, #06b6d4 100%);
            border-radius: 5px;
          }

          ::-webkit-scrollbar-thumb:hover {
            background: linear-gradient(135deg, #06b6d4 0%, #67e8f9 100%);
          }

          /* Responsive Design */
          @media (max-width: 1200px) {
            .permissions-container {
              grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
            }
          }

          @media (max-width: 768px) {
            .permissions-container {
              grid-template-columns: 1fr;
            }

            .permission-grid {
              grid-template-columns: repeat(2, 1fr);
            }

            .header-title {
              font-size: 18px;
            }

            #main-container {
              padding: 15px 10px;
            }
          }
        </style>
      </head>
      <body>
        <div id="main-container">
          <!-- Header Section -->
          <div class="header">
            <div class="header-top">
              <h1 class="header-title">
                <span class="header-icon">🔐</span>
                <span class="editable-label" id="permSetLabel" contenteditable="false">${permSet.label}</span>
              </h1>
              <button class="edit-mode-btn" id="editModeBtn" title="Toggle Edit Mode">
                <span class="edit-icon">✏️</span> Edit Mode
              </button>
            </div>
            <div class="header-label">${permSet.name}</div>
            <div class="header-description-wrapper">
              <div class="editable-description" id="permSetDescription" contenteditable="false">${permSet.description || 'No description'}</div>
            </div>
            <div class="header-meta">
              ${permSet.license ? `
              <div class="meta-item">
                <span class="meta-item-label">License:</span>
                <span class="meta-item-value">${permSet.license}</span>
              </div>
              ` : ''}
              <div class="meta-item">
                <span class="meta-item-label">Total Permissions:</span>
                <span class="meta-item-value">${totalPermissions}</span>
              </div>
            </div>
          </div>

          <!-- Flow Accesses Section -->
          ${this.generateFlowAccessesSection(permSet.flowAccesses)}

          <!-- Object Permissions Section -->
          ${this.generateObjectPermissionsSection(permSet.objectPermissions)}

          <!-- Field Permissions Section -->
          ${this.generateFieldPermissionsSection(permSet)}

          <!-- User Permissions Section -->
          ${this.generateUserPermissionsSection(permSet.userPermissions)}
        </div>

        <script>
          (function() {
            // Get VS Code API
            const vscode = acquireVsCodeApi();
            
            // Permission set data
            let permissionSetData = JSON.parse('${permSetData}');
            let editMode = false;
            let hasChanges = false; // Track if any changes were made
            let changeLog = []; // Track all changes made
            
            // Edit mode button
            const editModeBtn = document.getElementById('editModeBtn');
            
            const labelElem = document.getElementById('permSetLabel');
            const descElem = document.getElementById('permSetDescription');
            let originalLabel = labelElem.textContent;
            let originalDescription = descElem.textContent;
            
            editModeBtn.addEventListener('click', function() {
              editMode = !editMode;
              document.body.classList.toggle('edit-mode', editMode);
              editModeBtn.classList.toggle('active', editMode);
              editModeBtn.innerHTML = editMode 
                ? '<span class="edit-icon">💾</span> Save Changes' 
                : '<span class="edit-icon">✏️</span> Edit Mode';
              
              // Toggle contenteditable for label and description
              labelElem.contentEditable = editMode;
              descElem.contentEditable = editMode;
              
              if (editMode) {
                // Store original values
                originalLabel = labelElem.textContent;
                originalDescription = descElem.textContent;
                // Reset changes
                hasChanges = false;
                changeLog = [];
              } else {
                // Check if label or description changed
                const newLabel = labelElem.textContent.trim();
                const newDesc = descElem.textContent.trim();
                
                if (newLabel !== originalLabel) {
                  hasChanges = true;
                  changeLog.push({
                    type: 'metadata',
                    field: 'Label',
                    oldValue: originalLabel,
                    newValue: newLabel
                  });
                  permissionSetData.label = newLabel;
                }
                
                if (newDesc !== originalDescription) {
                  hasChanges = true;
                  changeLog.push({
                    type: 'metadata',
                    field: 'Description',
                    oldValue: originalDescription,
                    newValue: newDesc
                  });
                  permissionSetData.description = newDesc;
                }
                
                // Show confirmation if changes were made
                if (hasChanges) {
                  showChangeConfirmation();
                } else {
                  console.log('No changes to save');
                }
              }
            });
            
            // Add click handlers to permission items and field badges
            document.addEventListener('click', function(e) {
              if (!editMode) return;
              
              const permItem = e.target.closest('.permission-item');
              if (permItem) {
                handlePermissionToggle(permItem);
                return;
              }
              
              const accessBadge = e.target.closest('.access-badge');
              if (accessBadge) {
                handleFieldPermissionToggle(accessBadge);
                return;
              }
            });
            
            function handlePermissionToggle(permItem) {
              // Get data attributes
              const objectName = permItem.closest('.permission-card')?.querySelector('.object-name')?.textContent;
              const permType = permItem.querySelector('.permission-label')?.textContent.toLowerCase();
              
              if (!objectName || !permType) return;
              
              // Find the permission in data
              const objPerm = permissionSetData.objectPermissions.find(p => p.object === objectName);
              if (!objPerm) return;
              
              // Toggle the permission
              const permissionMap = {
                'read': 'allowRead',
                'create': 'allowCreate',
                'edit': 'allowEdit',
                'delete': 'allowDelete',
                'view all': 'viewAllRecords',
                'modify all': 'modifyAllRecords'
              };
              
              const key = permissionMap[permType];
              if (key) {
                const oldValue = objPerm[key];
                objPerm[key] = !objPerm[key];
                hasChanges = true; // Mark that changes were made
                
                // Log the change
                changeLog.push({
                  type: 'object',
                  object: objectName,
                  permission: permType,
                  oldValue: oldValue,
                  newValue: objPerm[key]
                });
                
                // Update UI
                const icon = permItem.querySelector('.icon-check, .icon-cross');
                if (icon) {
                  icon.className = objPerm[key] ? 'icon-check' : 'icon-cross';
                  icon.textContent = objPerm[key] ? '✓' : '✗';
                }
                
                // Visual feedback
                permItem.style.background = 'rgba(16, 185, 129, 0.3)';
                permItem.style.transform = 'scale(1.1)';
                setTimeout(() => {
                  permItem.style.background = '';
                  permItem.style.transform = '';
                }, 200);
              }
            }
            
            function handleFieldPermissionToggle(badge) {
              // Get field name and permission type
              const fieldRow = badge.closest('.field-permission-row');
              if (!fieldRow) return;
              
              const fieldNameElem = fieldRow.querySelector('.field-name');
              if (!fieldNameElem) return;
              
              const fieldText = fieldNameElem.textContent;
              const badgeText = badge.textContent.replace('✎', '').trim().toLowerCase();
              
              // Get object name from card header
              const objectName = fieldRow.closest('.permission-card')?.querySelector('.object-name')?.textContent;
              if (!objectName) return;
              
              // Find the full field name
              const fullFieldName = objectName + '.' + fieldText;
              
              // Find the field permission in data
              const fieldPerm = permissionSetData.fieldPermissions.find(fp => fp.field === fullFieldName);
              if (!fieldPerm) return;
              
              // Toggle based on badge type
              if (badgeText === 'read') {
                const oldValue = fieldPerm.readable;
                fieldPerm.readable = !fieldPerm.readable;
                updateFieldBadge(badge, fieldPerm.readable);
                hasChanges = true;
                
                // Log the change
                changeLog.push({
                  type: 'field',
                  object: objectName,
                  field: fieldText,
                  permission: 'Readable',
                  oldValue: oldValue,
                  newValue: fieldPerm.readable
                });
              } else if (badgeText === 'edit') {
                const oldValue = fieldPerm.editable;
                fieldPerm.editable = !fieldPerm.editable;
                updateFieldBadge(badge, fieldPerm.editable);
                hasChanges = true;
                
                // Log the change
                changeLog.push({
                  type: 'field',
                  object: objectName,
                  field: fieldText,
                  permission: 'Editable',
                  oldValue: oldValue,
                  newValue: fieldPerm.editable
                });
              }
              
              // Visual feedback
              fieldRow.style.background = 'rgba(16, 185, 129, 0.3)';
              fieldRow.style.transform = 'scale(1.02)';
              setTimeout(() => {
                fieldRow.style.background = '';
                fieldRow.style.transform = '';
              }, 200);
            }
            
            function updateFieldBadge(badge, enabled) {
              if (enabled) {
                badge.className = 'access-badge badge-enabled';
              } else {
                badge.className = 'access-badge badge-disabled';
              }
            }
            
            function showEditHint() {
              const hint = document.createElement('div');
              hint.className = 'edit-hint';
              hint.id = 'editHint';
              hint.innerHTML = '💡 Click to toggle';
              
              // Append to header-top instead of body
              const headerTop = document.querySelector('.header-top');
              if (headerTop) {
                headerTop.appendChild(hint);
              }
              
              // Auto-hide after 4 seconds
              setTimeout(() => {
                if (editMode) { // Only hide if still in edit mode
                  hint.classList.add('fade-out');
                  setTimeout(() => hint.remove(), 400);
                }
              }, 4000);
            }
            
            function removeEditHint() {
              const hint = document.getElementById('editHint');
              if (hint) {
                hint.classList.add('fade-out');
                setTimeout(() => hint.remove(), 400);
              }
            }
            
            function showChangeConfirmation() {
              // Create overlay
              const overlay = document.createElement('div');
              overlay.className = 'confirmation-overlay';
              
              // Create modal
              const modal = document.createElement('div');
              modal.className = 'confirmation-modal';
              
              // Build changes HTML
              let changesHTML = '';
              changeLog.forEach(change => {
                if (change.type === 'metadata') {
                  changesHTML += \`
                    <div class="change-item">
                      <div><span class="object-name">📋 \${change.field}</span></div>
                      <div class="permission-change">
                        <span class="permission-value" style="color: #f59e0b;">"\${change.oldValue || '(empty)'}"</span>
                        →
                        <span class="permission-value" style="color: #10b981;">"\${change.newValue || '(empty)'}"</span>
                      </div>
                    </div>
                  \`;
                } else if (change.type === 'object') {
                  changesHTML += \`
                    <div class="change-item">
                      <div><span class="object-name">\${change.object}</span></div>
                      <div class="permission-change">
                        <strong>\${change.permission.charAt(0).toUpperCase() + change.permission.slice(1)}</strong>: 
                        <span class="permission-value \${change.oldValue ? '' : 'disabled'}">\${change.oldValue ? 'Enabled' : 'Disabled'}</span>
                        →
                        <span class="permission-value \${change.newValue ? '' : 'disabled'}">\${change.newValue ? 'Enabled' : 'Disabled'}</span>
                      </div>
                    </div>
                  \`;
                } else if (change.type === 'field') {
                  changesHTML += \`
                    <div class="change-item">
                      <div><span class="object-name">\${change.object}</span> → <span class="field-name">\${change.field}</span></div>
                      <div class="permission-change">
                        <strong>\${change.permission}</strong>: 
                        <span class="permission-value \${change.oldValue ? '' : 'disabled'}">\${change.oldValue ? 'Enabled' : 'Disabled'}</span>
                        →
                        <span class="permission-value \${change.newValue ? '' : 'disabled'}">\${change.newValue ? 'Enabled' : 'Disabled'}</span>
                      </div>
                    </div>
                  \`;
                }
              });
              
              modal.innerHTML = \`
                <h3>
                  <span>📝</span>
                  Review Changes (\${changeLog.length})
                </h3>
                <div class="changes-list">
                  \${changesHTML}
                </div>
                <div class="modal-buttons">
                  <button class="modal-btn modal-btn-cancel" id="cancelBtn">Cancel</button>
                  <button class="modal-btn modal-btn-confirm" id="confirmBtn">Confirm & Save</button>
                </div>
              \`;
              
              overlay.appendChild(modal);
              document.body.appendChild(overlay);
              
              // Button handlers
              document.getElementById('cancelBtn').addEventListener('click', function() {
                overlay.remove();
                // Re-enable edit mode
                editMode = true;
                document.body.classList.add('edit-mode');
                editModeBtn.classList.add('active');
                editModeBtn.innerHTML = '<span class="edit-icon">💾</span> Save Changes';
              });
              
              document.getElementById('confirmBtn').addEventListener('click', function() {
                overlay.remove();
                saveChanges();
              });
              
              // Close on overlay click
              overlay.addEventListener('click', function(e) {
                if (e.target === overlay) {
                  overlay.remove();
                  // Re-enable edit mode
                  editMode = true;
                  document.body.classList.add('edit-mode');
                  editModeBtn.classList.add('active');
                  editModeBtn.innerHTML = '<span class="edit-icon">💾</span> Save Changes';
                }
              });
            }
            
            function saveChanges() {
              // Send updated permission set to extension
              vscode.postMessage({
                type: 'savePermissionSet',
                data: permissionSetData,
                filePath: '${filePath || ''}'
              });
              
              // Show modern save notification in center
              const overlay = document.createElement('div');
              overlay.className = 'save-overlay';
              
              const notification = document.createElement('div');
              notification.className = 'save-notification';
              notification.innerHTML = \`
                <div class="save-spinner"></div>
                <div class="save-content">
                  <div class="save-icon">💾</div>
                  <div class="save-text">Saving changes...</div>
                </div>
              \`;
              
              overlay.appendChild(notification);
              document.body.appendChild(overlay);
              
              setTimeout(() => {
                overlay.classList.add('fade-out');
                setTimeout(() => overlay.remove(), 400);
              }, 2000);
            }
            
            // Listen for messages from extension
            window.addEventListener('message', event => {
              const message = event.data;
              switch (message.type) {
                case 'saveDone':
                  console.log('Save completed successfully');
                  break;
                case 'saveError':
                  alert('Error saving changes: ' + message.error);
                  break;
              }
            });
          })();
        </script>
        
        <style>
          /* Save Notification Overlay */
          .save-overlay {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.6);
            backdrop-filter: blur(4px);
            z-index: 2000;
            display: flex;
            align-items: center;
            justify-content: center;
            animation: fadeIn 0.3s ease;
          }

          .save-overlay.fade-out {
            animation: fadeOut 0.4s ease;
          }

          @keyframes fadeIn {
            from {
              opacity: 0;
            }
            to {
              opacity: 1;
            }
          }

          @keyframes fadeOut {
            from {
              opacity: 1;
            }
            to {
              opacity: 0;
            }
          }

          .save-notification {
            background: linear-gradient(145deg, #1a1a2e 0%, #16213e 100%);
            border: 2px solid rgba(16, 185, 129, 0.6);
            border-radius: 20px;
            padding: 30px 50px;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 20px;
            box-shadow: 0 10px 40px rgba(16, 185, 129, 0.3),
                        0 0 0 1px rgba(255, 255, 255, 0.1);
            animation: slideInScale 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
            position: relative;
            overflow: hidden;
          }

          .save-notification::before {
            content: '';
            position: absolute;
            top: 0;
            left: -100%;
            width: 100%;
            height: 100%;
            background: linear-gradient(90deg, transparent, rgba(16, 185, 129, 0.2), transparent);
            animation: shimmer 2s infinite;
          }

          @keyframes slideInScale {
            0% {
              transform: scale(0.5) translateY(50px);
              opacity: 0;
            }
            100% {
              transform: scale(1) translateY(0);
              opacity: 1;
            }
          }

          @keyframes shimmer {
            0% {
              left: -100%;
            }
            100% {
              left: 100%;
            }
          }

          .save-spinner {
            width: 50px;
            height: 50px;
            border: 4px solid rgba(16, 185, 129, 0.2);
            border-top-color: #10b981;
            border-radius: 50%;
            animation: spin 1s linear infinite;
          }

          @keyframes spin {
            to {
              transform: rotate(360deg);
            }
          }

          .save-content {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 12px;
            z-index: 1;
          }

          .save-icon {
            font-size: 32px;
            animation: bounce 1s infinite;
          }

          @keyframes bounce {
            0%, 100% {
              transform: translateY(0);
            }
            50% {
              transform: translateY(-10px);
            }
          }

          .save-text {
            color: #10b981;
            font-size: 14px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 1px;
            text-shadow: 0 2px 10px rgba(16, 185, 129, 0.5);
          }
        </style>
      </body>
      </html>
    `;
  }
}

