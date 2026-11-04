import {maskSensitiveData} from './maskSensitiveData';export const safeLog=maskSensitiveData({password:'secret',nested:{email:'alice@example.test'}});
