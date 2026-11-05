/**
 * Utility functions for date and time handling in the variable system
 */

/**
 * Get current date in YYYY-MM-DD format
 */
export const getCurrentDate = (): string => {
  const now = new Date();
  return now.toLocaleDateString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).replace(/\//g, '-');
};

/**
 * Get current time in HH:MM format
 */
export const getCurrentTime = (): string => {
  const now = new Date();
  return now.toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
};

/**
 * Get current date and time in YYYY-MM-DD HH:MM JST format
 */
export const getCurrentDateTime = (): string => {
  const date = getCurrentDate();
  const time = getCurrentTime();
  return `${date} ${time} JST`;
};

/**
 * Get the Date/Time variable structure for the suggestion system
 * This creates a JSON-like structure that can be navigated
 */
export const getDateTimeVariable = (): any => {
  return {
    '現在の日付': getCurrentDate(),
    '現在の時刻': getCurrentTime(),
    '現在の日付時刻': getCurrentDateTime()
  };
};

/**
 * Built-in variable definitions
 */
export interface BuiltInVariable {
  nodeId: string;
  nodeName: string;
  outputKey: string;
  label: string;
  handleType: string;
  isJson: boolean;
  getValue: () => any;
}

/**
 * Get all built-in variables
 */
export const getBuiltInVariables = (): BuiltInVariable[] => {
  return [
    {
      nodeId: '__builtin_datetime',
      nodeName: '日付/時刻',
      outputKey: 'output_json',
      label: '日付/時刻 (JSON)',
      handleType: 'JSON',
      isJson: true,
      getValue: getDateTimeVariable
    }
  ];
};

/**
 * Check if a nodeId is a built-in variable
 */
export const isBuiltInVariable = (nodeId: string): boolean => {
  return nodeId.startsWith('__builtin_');
};

/**
 * Mapping between English and Japanese datetime path names
 */
export const DATETIME_PATH_MAP: Record<string, string> = {
  'date': '現在の日付',
  'time': '現在の時刻',
  'datetime': '現在の日付時刻',
  '現在の日付': 'date',
  '現在の時刻': 'time',
  '現在の日付時刻': 'datetime',
};

/**
 * Normalize datetime path (convert English to Japanese for internal storage)
 * If path is English (date, time, datetime), convert to Japanese
 * If path is already Japanese, keep it as-is
 */
export const normalizeDateTimePath = (path: string): string => {
  // Check if it's an English path that needs conversion to Japanese
  const englishToJapanese: Record<string, string> = {
    'date': '現在の日付',
    'time': '現在の時刻',
    'datetime': '現在の日付時刻',
  };
  
  // If it's English, convert to Japanese; otherwise return as-is
  return englishToJapanese[path] || path;
};

/**
 * Resolve a built-in variable value
 */
export const resolveBuiltInVariable = (nodeId: string, path?: string): any => {
  if (nodeId === '__builtin_datetime') {
    const dateTimeData = getDateTimeVariable();
    
    if (!path) {
      return dateTimeData;
    }
    
    // Handle both Japanese and English path names
    const normalizedPath = normalizeDateTimePath(path);
    
    // Try Japanese path first (original format)
    if (dateTimeData[path]) {
      return dateTimeData[path];
    }
    
    // Try normalized path (English -> Japanese)
    if (normalizedPath !== path && dateTimeData[normalizedPath]) {
      return dateTimeData[normalizedPath];
    }
    
    return undefined;
  }
  
  return undefined;
};
