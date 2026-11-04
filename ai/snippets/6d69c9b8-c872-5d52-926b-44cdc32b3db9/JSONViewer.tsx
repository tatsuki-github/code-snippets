import React, { useState, useCallback, useEffect } from 'react';

interface CustomJsonViewerProps {
  data: any;
  onSelectPath: (path: string) => void;
  onDoubleClick?: (path: string) => void; // Optional double-click handler
  initialExpandLevel?: number;
  currentKeyPath?: string; // Added to track currently selected path
  expandedPaths?: Set<string>; // External expanded paths state
  onExpandedPathsChange?: (paths: Set<string>) => void; // Callback for expanded paths changes
  showSearchBar?: boolean; // New prop to control search bar visibility
}

const CustomJsonViewer: React.FC<CustomJsonViewerProps> = ({
  data,
  onSelectPath,
  initialExpandLevel = 1,
  currentKeyPath = '',
  expandedPaths: externalExpandedPaths,
  onExpandedPathsChange,
  showSearchBar = false // default to false
}) => {
  // Helper function to populate initial expanded paths
  const getInitialExpandedPaths = useCallback((obj: any, initialLevel: number): Set<string> => {
    const expandedPaths = new Set<string>();

    const populatePaths = (value: any, path: string = '', level: number = 0) => {
      if (value && typeof value === 'object' && level < initialLevel) {
        // Add current path to expanded set
        if (path) expandedPaths.add(path);

        // Recursively process children
        Object.entries(value).forEach(([key, val]) => {
          const childPath = path ?
            (Array.isArray(value) ? `${path}[${key}]` : `${path}.${key}`) :
            key;
          populatePaths(val, childPath, level + 1);
        });
      }
    };

    populatePaths(obj);
    return expandedPaths;
  }, []);
  // Track expanded paths in the parent component - initialize immediately
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() =>
    externalExpandedPaths || getInitialExpandedPaths(data, initialExpandLevel)
  );

  // Track hovered path for highlighting
  const [hoveredPath, setHoveredPath] = useState<string>('');
  // Toggle expansion state for a path
  const toggleExpansion = useCallback((path: string) => {
    setExpandedPaths(prev => {
      const newPaths = new Set(prev);
      if (newPaths.has(path)) {
        newPaths.delete(path);
      } else {
        newPaths.add(path);
      }

      // Call the callback if provided
      if (onExpandedPathsChange) {
        onExpandedPathsChange(newPaths);
      }

      return newPaths;
    });
  }, [onExpandedPathsChange]);

  // Update internal state when external expandedPaths changes
  useEffect(() => {
    if (externalExpandedPaths) {
      setExpandedPaths(externalExpandedPaths);
    }
  }, [externalExpandedPaths]);

  // Format path segment
  const formatPathSegment = useCallback((basePath: string, key: string | number): string => {
    if (basePath === '') return String(key);

    // Handle array indices with brackets
    if (typeof key === 'number' || !isNaN(Number(key))) {
      return `${basePath}[${key}]`;
    }

    // Handle object properties with dot notation
    return `${basePath}.${key}`;
  }, []);

  const [search, setSearch] = useState('');

  // Helper to check if a value or key matches the search
  const matchesSearch = useCallback((key: string, value: any) => {
    if (!search) return false;
    const searchLower = search.toLowerCase();
    if (key.toLowerCase().includes(searchLower)) return true;
    if (typeof value === 'string' && value.toLowerCase().includes(searchLower)) return true;
    if (typeof value === 'number' && value.toString().includes(searchLower)) return true;
    if (typeof value === 'boolean' && value.toString().includes(searchLower)) return true;
    return false;
  }, [search]);

  // Recursive component to render JSON nodes
  const JsonNode = useCallback(({    value,
    path = '',
    level = 0
  }: {
    value: any;
    path?: string;
    level?: number;
  }) => {
    const isObject = value !== null && typeof value === 'object';
    const isArray = Array.isArray(value);    const isExpanded = expandedPaths.has(path);
    const isHighlighted = hoveredPath === path || currentKeyPath === path;
    // Format for display
    // Get the property name without indices
    const propName = path ? path.split('.').pop()?.split('[').shift() || path : 'root';

    // Determine if this is an array index item
    const isArrayItem = path && /\[\d+\]$/.test(path);
    const arrayIndex = isArrayItem ? path.match(/\[(\d+)\]$/)?.[1] : null;

    // Format display name based on node type and path
    let displayPath = propName;
    if (isArrayItem && arrayIndex !== null) {
      displayPath = `[${arrayIndex}]`;
    }

    // Highlight if matches search
    const keyMatches = matchesSearch(displayPath, value);
    let valueMatches = false;
    if (!isObject && search) {
      valueMatches = matchesSearch('', value);
    }

    // Handle click to expand/collapse
    const handleClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      if (isObject) {
        toggleExpansion(path);
      }
      onSelectPath(path);
    };

    // Mouse over/out handlers for highlighting
    const handleMouseOver = () => setHoveredPath(path);
    const handleMouseOut = () => setHoveredPath('');

    if (isObject) {
      const entries = Object.entries(value);

      // If searching, only show matching branches
      const filteredEntries = search
        ? entries.filter(([k, v]) => matchesSearch(k, v) || (typeof v === 'object' && JSON.stringify(v).toLowerCase().includes(search.toLowerCase())))
        : entries;

      return (
        <div
          className="json-node"
          style={{ marginLeft: level > 0 ? '12px' : '0' }}
          onMouseOver={handleMouseOver}
          onMouseOut={handleMouseOut}
        >
          <div
            className="json-node-header"
            onClick={handleClick}
            style={{
              cursor: 'pointer',
              fontWeight: 500,
              padding: '2px 2px',
              userSelect: 'none',
              color: keyMatches ? '#d35400' : '#333',
              backgroundColor: isHighlighted ? 'rgba(64, 158, 255, 0.1)' : keyMatches ? 'rgba(255, 215, 0, 0.15)' : 'transparent',
              borderRadius: '2px',
              border: '1px dashed transparent'
            }}
          >
            <span style={{ marginRight: '4px' }}>
              {isExpanded ? '−' : '+'}
            </span>
            <span style={{
              color: isArray ? '#0077aa' : '#116644',
              fontWeight: 'bold'
            }}>
              {displayPath}
            </span>
            <span style={{ marginLeft: '4px', color: '#666' }}>
              {isArray
                ? <span style={{ color: '#999' }}>{` [${filteredEntries.length} items]`}</span>
                : <span style={{ color: '#999' }}>{` {${filteredEntries.length} fields}`}</span>}
            </span>
          </div>
          {isExpanded && (
            <div className="json-node-content">
              {filteredEntries.map(([key, val]) => (
                <JsonNode
                  key={key}
                  value={val}
                  path={formatPathSegment(path, isArray ? Number(key) : key)}
                  level={level + 1}
                />
              ))}
            </div>
          )}
        </div>
      );
    } else {
      // Primitive values
      return (
        <div
          className="json-leaf"
          onClick={handleClick}
          onMouseOver={handleMouseOver}
          onMouseOut={handleMouseOut}
          style={{
            marginLeft: level > 0 ? '12px' : '0',
            padding: '2px 0',
            cursor: 'pointer',
            backgroundColor: isHighlighted ? 'rgba(64, 158, 255, 0.1)' : valueMatches ? 'rgba(255, 215, 0, 0.15)' : 'transparent',
            borderRadius: '2px',
            color: valueMatches ? '#d35400' : undefined
          }}
        >
          <span style={{ color: '#555' }}>{displayPath}: </span>
          <span style={{
            color:
              typeof value === 'string' ? '#ca3131' :
              typeof value === 'number' ? '#1a1aa6' :
              typeof value === 'boolean' ? '#8000ff' :
              value === null ? '#777777' : '#000'
          }}>
            {typeof value === 'string'
              ? (value.length > 50 ? `"${value.substring(0, 50)}..."` : `"${value}"`)
              : value === null ? 'null'
              : String(value)}
          </span>
        </div>
      );
    }
  }, [expandedPaths, toggleExpansion, formatPathSegment, onSelectPath, currentKeyPath, hoveredPath, search, matchesSearch]);

  return (
    <div
      className="custom-json-viewer nodrag nowheel"
      style={{
        fontFamily: 'monospace',
        fontSize: '12px',
        padding: '8px',
        overflow: 'auto'
      }}
    >
      {showSearchBar && (
        <div style={{ marginBottom: 8 }}>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search key or value..."
            style={{ width: '100%', padding: '4px', fontSize: '12px', borderRadius: '4px', border: '1px solid #ccc' }}
          />
        </div>
      )}
      <style>
        {`
        .json-node-header:hover {
          border: 1px dashed #ccc !important;
        }
        .json-leaf:hover {
          border: 1px dashed #ccc !important;
        }
        .json-node-content {
          border-left: 1px dotted #ddd;
          margin-left: 3px;
          padding-left: 8px;
        }
        `}
      </style>
      <JsonNode value={data} />
    </div>
  );
};

export default React.memo(CustomJsonViewer);
