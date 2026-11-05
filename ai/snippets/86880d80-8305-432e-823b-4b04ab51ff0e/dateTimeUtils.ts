/**
 * Backend utility functions for date and time handling in the variable system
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
 * Resolve a built-in variable value
 */
export const resolveBuiltInVariable = (nodeId: string, path?: string): any => {
  if (nodeId === '__builtin_datetime') {
    const dateTimeData = getDateTimeVariable();
    
    if (!path) {
      return dateTimeData;
    }
    
    // Handle path navigation for date/time with Japanese property names
    switch (path) {
      case '現在の日付':
        return dateTimeData['現在の日付'];
      case '現在の時刻':
        return dateTimeData['現在の時刻'];
      case '現在の日付時刻':
        return dateTimeData['現在の日付時刻'];
      default:
        return undefined;
    }
  }
  
  return undefined;
};
