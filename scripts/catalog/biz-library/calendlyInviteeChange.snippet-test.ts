import { describe, expect, it } from 'vitest';
import { classifyCalendlyInvitee } from './calendlyInviteeChange';

const uri = (id: string) => `https://api.calendly.com/scheduled_events/EV1/invitees/${id}`;

describe('calendlyInviteeChange', () => {
  it('新規の予約（invitee.created）', () => {
    expect(classifyCalendlyInvitee({ event: 'invitee.created', payload: { uri: uri('A') } })).toEqual({ kind: 'created', uri: uri('A'), previous: null });
  });
  it('日程変更で作られた予約は、置き換え元の招待を示す', () => {
    expect(classifyCalendlyInvitee({ event: 'invitee.created', payload: { uri: uri('B'), old_invitee: uri('A') } })).toMatchObject({ kind: 'created', previous: uri('A') });
  });
  it('キャンセル。日程変更に伴うものは rescheduled と置き換え先を示す', () => {
    expect(classifyCalendlyInvitee({ event: 'invitee.canceled', payload: { uri: uri('A') } })).toEqual({ kind: 'canceled', uri: uri('A'), rescheduled: false, next: null });
    expect(classifyCalendlyInvitee({ event: 'invitee.canceled', payload: { uri: uri('A'), rescheduled: true, new_invitee: uri('B') } })).toEqual({ kind: 'canceled', uri: uri('A'), rescheduled: true, next: uri('B') });
  });
  it('対象外のイベントは null', () => {
    expect(classifyCalendlyInvitee({ event: 'routing_form_submission.created', payload: { uri: 'x' } })).toBeNull();
  });
  it('自分自身を置き換える・URI の形式が違うものは拒否する', () => {
    expect(() => classifyCalendlyInvitee({ event: 'invitee.created', payload: { uri: uri('A'), old_invitee: uri('A') } })).toThrow('itself');
    expect(() => classifyCalendlyInvitee({ event: 'invitee.canceled', payload: { uri: uri('A'), new_invitee: uri('A') } })).toThrow('itself');
    expect(() => classifyCalendlyInvitee({ event: 'invitee.created', payload: { uri: 'https://evil.example.com/scheduled_events/E/invitees/A' } })).toThrow('Invalid Calendly invitee URI');
    expect(() => classifyCalendlyInvitee({ event: 'invitee.created', payload: { uri: uri('A') + '/x' } })).toThrow(TypeError);
  });
});
