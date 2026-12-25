import {createHash} from 'node:crypto';

// HTML parsers normalize CRLF and CR before executing inline scripts. Hash
// exactly that source and emit the same normalized bytes on every platform.
export const inlineSource = body => body.replace(/\r\n?/g, '\n');
export const inlineHash = body => "'sha256-"+createHash('sha256').update(inlineSource(body)).digest('base64')+"'";
