import assert from 'node:assert/strict';
import {validate,vendors} from '../assets/academy-live-catalogue.mjs';
for(const vendor of vendors){assert.deepEqual(validate({source:'Dataverse',status:'live',vendor,retrievedAt:new Date().toISOString(),records:[]},vendor),[]);assert.throws(()=>validate({source:'Dataverse',status:'unavailable',vendor,records:[]},vendor));assert.throws(()=>validate({source:'Dataverse',status:'live',vendor:'invalid',retrievedAt:new Date().toISOString(),records:[]},vendor));}
console.log('Pass: empty live, unavailable and mismatched-vendor states for all '+vendors.size+' vendor IDs');
