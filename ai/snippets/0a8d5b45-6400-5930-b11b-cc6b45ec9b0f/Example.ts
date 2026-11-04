import {addBOMToCSV,createBlobWithBOM} from './bomUtils'; export const text=addBOMToCSV('name,value\nA,1'); export const blob=createBlobWithBOM('name,value\nA,1');
