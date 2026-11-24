import { describe, expect, it } from 'vitest';
import { detectLanguage, splitByLanguage } from './languageDetect';

const lang = (s: string) => detectLanguage(s).lang;

describe('detectLanguage', () => {
  it('文字の種類で判定する言語', () => {
    expect(lang('注文した商品がまだ届きません')).toBe('ja');
    expect(lang('カタカナダケノブン')).toBe('ja');
    expect(lang('経費精算規程第三条')).toBe('zh'); // かなが無い漢字だけの文は中国語として扱う（日本語の見出しは注意）
    expect(lang('働き方改革')).toBe('ja'); // 日本語にしか無い漢字
    expect(lang('주문한 상품이 아직 도착하지 않았습니다')).toBe('ko');
    expect(lang('Где мой заказ? Я его не получил')).toBe('ru');
    expect(lang('أين طلبي؟ لم أستلمه بعد')).toBe('ar');
    expect(lang('คำสั่งซื้อของฉันอยู่ที่ไหน')).toBe('th');
    expect(lang('मेरा ऑर्डर कहाँ है')).toBe('hi');
  });
  it('中国語の簡体字・繁体字の手がかり', () => {
    expect(detectLanguage('我们还没有收到这个订单')).toMatchObject({ lang: 'zh', variant: 'simplified' });
    expect(detectLanguage('我們還沒有收到這個訂單')).toMatchObject({ lang: 'zh', variant: 'traditional' });
  });
  it('ラテン文字の言語（よく出る単語と特有の文字）', () => {
    expect(lang('I have not received my order and the tracking page is empty')).toBe('en');
    expect(lang('¿Dónde está mi pedido? No lo he recibido todavía')).toBe('es');
    expect(lang('Je n\'ai pas reçu ma commande et le suivi est vide')).toBe('fr');
    expect(lang('Ich habe meine Bestellung nicht erhalten, bitte prüfen Sie das')).toBe('de');
    expect(lang('Eu não recebi o meu pedido e você não respondeu')).toBe('pt');
    expect(lang('Saya belum menerima pesanan yang saya buat dengan kartu ini')).toBe('id');
    expect(lang('Tôi chưa nhận được đơn hàng của mình')).toBe('vi');
  });
  it('URL・メール・コード・数字は数えず、短すぎれば unknown', () => {
    expect(lang('ログインできません https://example.com/login?error=invalid_password user@example.com')).toBe('ja');
    expect(lang('エラーです `TypeError: Cannot read properties of undefined (reading map)`')).toBe('ja');
    expect(lang('OK')).toBe('unknown');
    expect(lang('12345 678')).toBe('unknown');
    expect(lang('')).toBe('unknown');
    expect(detectLanguage('日本語の文章です').confidence).toBeGreaterThan(0.9);
  });
});

describe('splitByLanguage', () => {
  it('日英混在の文を言語ごとの区間に分ける', () => {
    const parts = splitByLanguage('この機能は便利です。However, the API key is required. 設定画面から発行してください。');
    expect(parts.map((p) => p.lang)).toEqual(['ja', 'en', 'ja']);
    expect(parts.map((p) => p.text).join('').replace(/\s/g, '')).toBe('この機能は便利です。However,theAPIkeyisrequired.設定画面から発行してください。');
  });
});
