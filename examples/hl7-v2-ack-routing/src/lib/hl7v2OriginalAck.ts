type AckOptions = { id: string; timestamp: string; code: 'AA' | 'AE' | 'AR' };

export function buildHl7OriginalAck(message: string, ack: AckOptions) {
  const first = message.split(/\r\n?|\n/, 1)[0];
  const field = first[3];
  if (!first.startsWith('MSH') || !field || !/^[!-~]$/.test(field) || /[A-Za-z0-9]/.test(field)) {
    throw new SyntaxError('Invalid HL7 MSH segment');
  }
  const fields = first.split(field);
  const [, encoding, sender, senderFacility, receiver, receiverFacility, , , type, originalId, processing, version, , , acceptAck, appAck] = fields;
  if (!encoding || encoding.length !== 4 || new Set(encoding + field).size !== 5 || /[^\x21-\x7e]/.test(encoding) ||
      version !== '2.5.1' || !originalId || !processing || acceptAck || appAck) throw new SyntaxError('Invalid or unsupported HL7 MSH');
  const component = encoding[0];
  const [messageCode, trigger] = (type ?? '').split(component);
  if (!/^[A-Z0-9]{3}$/.test(messageCode) || !/^[A-Z0-9]{3}$/.test(trigger ?? '') ||
      !/^[A-Za-z0-9_.-]{1,199}$/.test(ack.id) || [...encoding + field].some((char) => ack.id.includes(char)) ||
      !/^\d{14}(?:[+-]\d{4})?$/.test(ack.timestamp) || ack.timestamp.includes(field) ||
      !['AA', 'AE', 'AR'].includes(ack.code)) throw new SyntaxError('Invalid HL7 ACK metadata');
  const header = ['MSH', encoding, receiver, receiverFacility, sender, senderFacility, ack.timestamp, '',
    ['ACK', trigger, 'ACK'].join(component), ack.id, processing, version].join(field);
  return header + '\r' + ['MSA', ack.code, originalId].join(field) + '\r';
}
