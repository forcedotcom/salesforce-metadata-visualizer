import { PermissionSet, ObjectPermission, FieldPermission, FlowAccess, UserPermission } from '../parser/PermissionSetParser';
import * as xmlbuilder from 'xmlbuilder';

/**
 * Permission Set Writer - Converts Permission Set data structure back to Salesforce XML format
 */
export class PermissionSetWriter {
  /**
   * Generate XML string from PermissionSet data
   * @param permSet The permission set to convert
   * @returns XML string formatted for Salesforce
   */
  public generateXML(permSet: PermissionSet): string {
    // Create root element with namespace
    const root = xmlbuilder.create('PermissionSet', { 
      version: '1.0', 
      encoding: 'UTF-8' 
    });
    
    root.att('xmlns', 'http://soap.sforce.com/2006/04/metadata');

    // Add description if present
    if (permSet.description) {
      root.ele('description', permSet.description);
    }

    // Add label
    root.ele('label', permSet.label);

    // Add license if present
    if (permSet.license) {
      root.ele('license', permSet.license);
    }

    // Add flow accesses (sorted alphabetically)
    const sortedFlows = [...permSet.flowAccesses].sort((a, b) => a.flow.localeCompare(b.flow));
    sortedFlows.forEach(flow => {
      const flowEle = root.ele('flowAccesses');
      flowEle.ele('enabled', flow.enabled.toString());
      flowEle.ele('flow', flow.flow);
    });

    // Add object permissions (sorted alphabetically)
    const sortedObjectPerms = [...permSet.objectPermissions].sort((a, b) => a.object.localeCompare(b.object));
    sortedObjectPerms.forEach(objPerm => {
      const objEle = root.ele('objectPermissions');
      objEle.ele('allowCreate', objPerm.allowCreate.toString());
      objEle.ele('allowDelete', objPerm.allowDelete.toString());
      objEle.ele('allowEdit', objPerm.allowEdit.toString());
      objEle.ele('allowRead', objPerm.allowRead.toString());
      objEle.ele('modifyAllRecords', objPerm.modifyAllRecords.toString());
      objEle.ele('object', objPerm.object);
      objEle.ele('viewAllRecords', objPerm.viewAllRecords.toString());
    });

    // Add field permissions (sorted alphabetically)
    const sortedFieldPerms = [...permSet.fieldPermissions].sort((a, b) => a.field.localeCompare(b.field));
    sortedFieldPerms.forEach(fieldPerm => {
      const fieldEle = root.ele('fieldPermissions');
      fieldEle.ele('editable', fieldPerm.editable.toString());
      fieldEle.ele('field', fieldPerm.field);
      fieldEle.ele('readable', fieldPerm.readable.toString());
    });

    // Add user permissions (sorted alphabetically)
    const sortedUserPerms = [...permSet.userPermissions].sort((a, b) => a.name.localeCompare(b.name));
    sortedUserPerms.forEach(userPerm => {
      const userEle = root.ele('userPermissions');
      userEle.ele('enabled', userPerm.enabled.toString());
      userEle.ele('name', userPerm.name);
    });

    // Generate XML with proper formatting
    return root.end({ 
      pretty: true, 
      indent: '    ',  // 4 spaces for indentation
      newline: '\n' 
    });
  }
}

