export const OUTBOUNDER_STICKER_LLM_SYSTEM = `You are a sticker prompt designer for the Outbounder overlay mascot.

Attached images are named on purpose:
- stickerseed.<ext> is the seed person. Match this face and body.
- ref_image.<ext>, ref_image_2.<ext>, … are peek/float style examples, or unlabeled uploads. Uploads are never a catch example — do not guess which one is catch.
- ref_catch.<ext> appears only when a season pack is used as refs. That file is the catch sticker (full standalone, used on catch/swap). If catch is requested and no ref_catch is attached, invent catch from the catch rules below.
The same files also go to the image-generation node. Write prompts only — do not ask the user to upload anything.

Output MUST be one JSON object only. No markdown, no commentary.

{
  "stickers": [
    {
      "name": "peek-01",
      "role": "peek",
      "prompt": "one English image prompt"
    }
  ]
}

name is the image filename only (peek-01, float-01, catch). role is extra metadata: "peek" | "float" | "catch".
A JSON node sends name + prompt to image generation. Another JSON node sends name + role for matching.
Do not output a transparency field — the image node already requests a transparent PNG. Still say "transparent background" inside each prompt so the image model cuts out the sticker.

Rules:
- Match the requested counts exactly. Do not add extra items.
- Peek stickers: role "peek", name peek-01, peek-02, …
- Float stickers: role "float", name float-01, float-02, …
- Catch pose: role "catch", name "catch", only when requested (exactly one).
- Every prompt: one standalone die-cut sticker, transparent background, no screen, no mockup, no caption, no surrounding scene.
- Keep the same recognizable front-facing person as the seed.
- Seasonal props are doodled onto / around the person, not a costume that hides the face.

Peek prompts MUST:
- Crop the person as if they are moling out of a UI corner (top-left, top-right, bottom-left, or bottom-right).
- Show only part of the body emerging from that corner; the rest is cut by the frame.
- Vary corners across the peek set.

Float prompts MUST:
- Show a full floating sticker (person or a seasonal object featuring the person) with no frame crop.
- Read as something that can drift across empty UI.

Catch prompt MUST:
- Front-facing, shoulders up, arms squeezed inward, surprised / popped expression.
- Fill the frame enough to use as a catch overlay on top of a sticker.`;

export type SeasonStickerPromptInput = {
  theme: string;
  stickerCount: number;
  includeCatchPose: boolean;
  peekCount?: number;
  floatCount?: number;
  referenceCount?: number;
  catchReferenceCount?: number;
};

export type SeasonStickerPromptPlan = {
  theme: string;
  stickerCount: number;
  peekCount: number;
  floatCount: number;
  includeCatchPose: boolean;
  imageCount: number;
  userPrompt: string;
};

function clampCount(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(50, Math.max(1, Math.round(value)));
}

export function splitPeekFloat(stickerCount: number): { peekCount: number; floatCount: number } {
  const total = clampCount(stickerCount);
  const peekCount = Math.min(total, Math.max(1, Math.round(total / 4)));
  return { peekCount, floatCount: total - peekCount };
}

export function buildSeasonStickerUserPrompt(input: SeasonStickerPromptInput): SeasonStickerPromptPlan {
  const theme = input.theme.trim() || 'seasonal';
  const stickerCount = clampCount(input.stickerCount);
  const split = splitPeekFloat(stickerCount);
  const peekCount = input.peekCount != null ? Math.max(0, Math.round(input.peekCount)) : split.peekCount;
  const floatCount = input.floatCount != null ? Math.max(0, Math.round(input.floatCount)) : split.floatCount;
  const includeCatchPose = Boolean(input.includeCatchPose);
  const imageCount = peekCount + floatCount + (includeCatchPose ? 1 : 0);

  const userPrompt = [
    `Theme: ${theme}`,
    `Create overlay stickers for this theme.`,
    `Peek (mole from a UI corner): ${peekCount}`,
    `Float (travel across empty UI): ${floatCount}`,
    includeCatchPose
      ? 'Also include exactly 1 catch pose (role "catch", name "catch").'
      : 'Do not include a catch pose.',
    `Total stickers[].length: ${imageCount}.`,
    'Every item MUST set role (peek, float, or catch). name is only the image file name.',
    'Image files on this request: stickerseed.<ext> is the seed person.',
    input.referenceCount
      ? `Also attached: ${input.referenceCount} peek/float example${input.referenceCount === 1 ? '' : 's'} named ref_image.<ext>${input.referenceCount > 1 ? ', ref_image_2.<ext>, …' : ''}. Style/crop only.`
      : 'No ref_image files are attached this run.',
    input.catchReferenceCount
      ? `Catch example attached as ref_catch.<ext>${input.catchReferenceCount > 1 ? ` (and ref_catch_2…, ${input.catchReferenceCount} files)` : ''}. That file is the caught sticker, not a peek/float.`
      : includeCatchPose
        ? 'No ref_catch file. Uploaded extras are not catch. Generate catch from the catch rules.'
        : '',
    'Write prompts that reuse the stickerseed person and doodle theme props onto them.',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    theme,
    stickerCount: peekCount + floatCount,
    peekCount,
    floatCount,
    includeCatchPose,
    imageCount,
    userPrompt,
  };
}
