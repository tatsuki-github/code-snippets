// Digital Clone type definitions and API fetch utilities
// Clone definitions are loaded dynamically from .digital-clone/clones/*.md

export type CloneId = string;

export interface DigitalClone {
    id: CloneId;
    name: string;
    age: string;
    description: string;
    color: string;        // Tailwind color class
    shortLabel: string;   // 3-4 char label
    systemPrompt: string;
}

// Extended clone detail with full metadata from markdown
export interface PsychologyTrait {
    name: string;
    description: string;
}

export interface LinguisticStyle {
    aspect: string;
    feature: string;
}

export interface TypicalExpression {
    category: string;
    examples: string;
}

export interface CloneRule {
    type: 'prohibited' | 'required';
    text: string;
}

export interface ProductReaction {
    product: string;
    reaction: string;
}

export interface CloneDetail extends DigitalClone {
    psychologyTraits: PsychologyTrait[];
    linguisticStyle: LinguisticStyle[];
    typicalExpressions: TypicalExpression[];
    rules: CloneRule[];
    productReactions: ProductReaction[];
    purchaseChannel: string;
    purchaseFrequency: string;
    infoSources: string;
}

interface ClonesApiResponse {
    clones: DigitalClone[];
    error?: string;
}

// Cache for loaded clones
let cachedClones: DigitalClone[] | null = null;

// Cache for clone details
const cachedDetails: Map<string, CloneDetail> = new Map();

/**
 * Fetch clone definitions from the API
 * Results are cached to avoid repeated API calls
 */
export async function fetchClones(): Promise<DigitalClone[]> {
    if (cachedClones) {
        return cachedClones;
    }

    try {
        const response = await fetch('/api/clones');
        if (!response.ok) {
            throw new Error(`Failed to fetch clones: ${response.status}`);
        }

        const data: ClonesApiResponse = await response.json();
        cachedClones = data.clones;
        return data.clones;
    } catch (error) {
        console.error('Error fetching clones:', error);
        return [];
    }
}

/**
 * Clear the clone cache (useful for when files are updated)
 */
export function clearCloneCache(): void {
    cachedClones = null;
}

/**
 * Get a specific clone by ID (requires clones to be fetched first)
 */
export function getCloneById(clones: DigitalClone[], id: CloneId): DigitalClone | undefined {
    return clones.find(c => c.id === id);
}

/**
 * Get a clone by index (requires clones to be fetched first)
 */
export function getCloneByIndex(clones: DigitalClone[], index: number): DigitalClone | null {
    if (index >= 0 && index < clones.length) {
        return clones[index];
    }
    return null;
}

/**
 * Fetch detailed clone information by ID
 * Results are cached per clone ID
 */
export async function fetchCloneDetail(id: CloneId): Promise<CloneDetail | null> {
    if (cachedDetails.has(id)) {
        return cachedDetails.get(id)!;
    }

    try {
        const response = await fetch(`/api/clones/${id}`);
        if (!response.ok) {
            throw new Error(`Failed to fetch clone detail: ${response.status}`);
        }

        const data: CloneDetail = await response.json();
        cachedDetails.set(id, data);
        return data;
    } catch (error) {
        console.error(`Error fetching clone detail for ${id}:`, error);
        return null;
    }
}
