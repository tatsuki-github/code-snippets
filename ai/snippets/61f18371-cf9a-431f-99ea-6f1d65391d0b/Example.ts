import {isClaudeSamplingTemperatureDeprecated,usesBetweenToolsThinkingOff} from './claudeSamplingTemperature';
export const noTemp=isClaudeSamplingTemperatureDeprecated('claude-sonnet-5-5');
export const between=usesBetweenToolsThinkingOff('anthropic.claude-sonnet-5-5-v1');
