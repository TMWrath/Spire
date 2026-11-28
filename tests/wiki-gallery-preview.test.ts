import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryPreview} from '../client/wiki-gallery-preview';
import {setAttachmentResolver} from '../client/attachment-urls';
test('project-relative and local paths use attachment mapping without editing the entry',()=>{
 setAttachmentResolver(p=>'mapped:'+p);
 const from='Projects/P/Wiki/Home.md',path='Attachments/a #1(2).png';
 assert.equal(galleryPreview('![x](<../../../Attachments/a%20%231(2).png>)',from,[path]),'mapped:'+path);
 assert.equal(galleryPreview('![x](./photo.png "title")',from,[]),'mapped:Projects/P/Wiki/photo.png');
 assert.equal(galleryPreview('![x](../../../../outside.png)',from,[]),undefined);
});
