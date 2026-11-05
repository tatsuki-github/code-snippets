import {resolveSafeSamlReturnTo} from './samlReturnToValidation';
const ctx={allowedOrigins:['https://app.example.test'],frontendOrigin:'https://app.example.test'};
export const ok=resolveSafeSamlReturnTo('/home',ctx);
export const blocked=resolveSafeSamlReturnTo('https://evil.example.test/',ctx);
