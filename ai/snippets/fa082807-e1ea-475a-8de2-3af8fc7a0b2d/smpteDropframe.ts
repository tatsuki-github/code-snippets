export function dropFrameIndex(label: string, nominalFps: 30 | 60) {
  const match = /^(\d{2}):(\d{2}):(\d{2});(\d{2})$/.exec(label);
  if (!match || (nominalFps !== 30 && nominalFps !== 60)) throw new SyntaxError('Invalid drop-frame timecode');
  const [hours, minutes, seconds, frames] = match.slice(1).map(Number);
  const dropped = nominalFps / 15;
  if (hours >= 24 || minutes >= 60 || seconds >= 60 || frames >= nominalFps ||
      (minutes % 10 !== 0 && seconds === 0 && frames < dropped)) throw new SyntaxError('Skipped or invalid drop-frame label');
  const elapsedMinutes = hours * 60 + minutes;
  return (elapsedMinutes * 60 + seconds) * nominalFps + frames - dropped * (elapsedMinutes - Math.floor(elapsedMinutes / 10));
}
