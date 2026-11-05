/**
 * Utility functions for converting between real node IDs and aliases (n1, n2, n3...)
 *
 * This enables seamless communication:
 * - User messages: Convert real IDs → aliases (before sending to model)
 * - Model responses: Convert aliases → real IDs (before displaying to user)
 * - Action descriptions: Convert aliases → real IDs (for user-friendly display)
 */

export type AliasMap = Record<string, string>; // alias -> realId (e.g., "n1" -> "llm-1234567890")

/**
 * Converts real node IDs to aliases in text
 *
 * @param text - Text containing real node IDs
 * @param aliasMap - Map of aliases to real IDs (e.g., { "n1": "llm-1234567890" })
 * @param reverseAliasMap - Optional reverse map (realId -> alias) for faster lookup
 * @returns Text with node IDs replaced by aliases
 */
export function convertNodeIdsToAliases(
  text: string,
  aliasMap: AliasMap,
  reverseAliasMap?: Record<string, string>
): string {
  if (typeof text !== 'string') {
    return text || ''; // Not a string, return empty string or original value
  }

  if (!aliasMap || Object.keys(aliasMap).length === 0) {
    return text; // No aliases available, return original
  }

  // Build reverse map if not provided
  const reverseMap = reverseAliasMap || (() => {
    const map: Record<string, string> = {};
    Object.keys(aliasMap).forEach(alias => {
      map[aliasMap[alias]] = alias;
    });
    return map;
  })();

  // Pattern to match node IDs: alphanumeric, underscore, hyphen, followed by hyphen and numbers
  // Examples: "llm-1234567890", "input-9876543210"
  const nodeIdRegex = /\b([a-zA-Z0-9_-]+-[0-9]+)\b/g;

  return text.replace(nodeIdRegex, (match) => {
    // Check if this node ID has an alias
    const alias = reverseMap[match];
    if (alias) {
      return alias; // Replace with alias (e.g., "n1")
    }
    // No alias found, keep original ID
    return match;
  });
}

/**
 * Converts aliases to real node IDs in text
 *
 * @param text - Text containing aliases (n1, n2, n3...)
 * @param aliasMap - Map of aliases to real IDs (e.g., { "n1": "llm-1234567890" })
 * @returns Text with aliases replaced by real node IDs
 */
export function convertAliasesToNodeIds(
  text: string,
  aliasMap: AliasMap
): string {
  if (typeof text !== 'string') {
    return text || ''; // Not a string, return empty string or original value
  }

  if (!aliasMap || Object.keys(aliasMap).length === 0) {
    return text; // No aliases available, return original
  }

  // Sort aliases by length (longest first) to avoid partial matches
  // e.g., "n10" should match before "n1"
  const sortedAliases = Object.keys(aliasMap).sort((a, b) => b.length - a.length);

  let result = text;

  // Replace each alias with its real node ID
  for (const alias of sortedAliases) {
    // Escape special regex characters in alias
    const escapedAlias = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Match whole word boundaries to avoid partial matches
    const aliasRegex = new RegExp(`\\b${escapedAlias}\\b`, 'g');
    const realId = aliasMap[alias];

    result = result.replace(aliasRegex, realId);
  }

  return result;
}

/**
 * Converts node IDs in IR format strings to aliases
 * Converts patterns like ${nodeId} or ${nodeId.path} to {{alias}} or {{alias.path}}
 * Also converts built-in variables like ${condition.equals} or ${datetime.date} to {{condition.equals}} or {{datetime.date}}
 *
 * @param text - Text containing ${nodeId} patterns (IR format)
 * @param aliasMap - Map of aliases to real IDs (e.g., { "n1": "llm-1234567890" })
 * @param reverseAliasMap - Optional reverse map (realId -> alias) for faster lookup
 * @returns Text with node IDs in ${...} patterns replaced by aliases in {{...}} format, and all ${...} converted to {{...}}
 */
export function convertIRFormatNodeIdsToAliases(
  text: string,
  aliasMap: AliasMap,
  reverseAliasMap?: Record<string, string>
): string {
  if (typeof text !== 'string') {
    return text;
  }

  if (!aliasMap || Object.keys(aliasMap).length === 0) {
    return text;
  }

  // Build reverse map if not provided
  const reverseMap = reverseAliasMap || (() => {
    const map: Record<string, string> = {};
    Object.keys(aliasMap).forEach(alias => {
      map[aliasMap[alias]] = alias;
    });
    return map;
  })();

  // Match {{nodeId}} or {{nodeId.path}}
  const doubleBraceNodeIdRegex = /\{\{([a-zA-Z0-9_-]+-[0-9]+)(\.[^}]*)?\}\}/g;

  return text.replace(doubleBraceNodeIdRegex, (match, nodeId, path = '') => {
    const alias = reverseMap[nodeId];
    if (!alias) return match;

    return `{{${alias}${path || ''}}}`;
  });
}

/**
 * Converts aliases in IR format strings to node IDs
 * Converts patterns like {{alias}} or {{alias.path}} to ${nodeId} or ${nodeId.path}
 * Also converts built-in variables like {{condition.equals}} or {{datetime.date}} to ${condition.equals} or ${datetime.date}
 * Also handles legacy ${alias} format for backward compatibility
 *
 * @param text - Text containing {{alias}} or ${alias} patterns (IR format)
 * @param aliasMap - Map of aliases to real IDs (e.g., { "n1": "llm-1234567890" })
 * @returns Text with aliases in {{...}} or ${...} patterns replaced by real node IDs in {{...}} format (frontend expects {{...}})
 */
export function convertIRFormatAliasesToNodeIds(
  text: string,
  aliasMap: AliasMap
): string {
  if (typeof text !== 'string') {
    return text;
  }

  if (!aliasMap || Object.keys(aliasMap).length === 0) {
    return text;
  }

  let result = text;

  const aliases = Object.keys(aliasMap).sort((a, b) => b.length - a.length);

  for (const alias of aliases) {
    const escapedAlias = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const realId = aliasMap[alias];

    const doubleBraceRegex = new RegExp(
      '\\{\\{' + escapedAlias + '(\\.([^}]*))?\\}\\}',
      'g'
    );

    result = result.replace(doubleBraceRegex, (match, pathPart = '') => {
      let processedPath = pathPart || '';

      if (processedPath.startsWith('.text')) {
        if (processedPath === '.text') {
          processedPath = '';
        } else {
          processedPath = processedPath.replace(/^\.text\./, '.');
        }
      }

      return `{{${realId}${processedPath}}}`;
    });
  }

  return result;
}
