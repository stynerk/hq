import test from 'node:test';
import assert from 'node:assert/strict';
import {collectDiscordImages, discordImageSummary, isDiscordImageAttachment} from './discord-images.mjs';

const types = [
  ['.jpg', 'image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xd9])],
  ['.png', 'image/png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])],
  ['.webp', 'image/webp', Buffer.from('RIFF\x00\x00\x00\x00WEBP')],
];
const file = (name = 'screen.png', extra = {}) => ({name, size: 10,
  url: `https://cdn.discordapp.com/attachments/10/11/${name}?hm=synthetic`, ...extra});
const message = (attachments = [], extra = {}) => ({id:'13', guildId:'guild',
  channel:{id:'channel'}, author:{id:'owner',bot:false}, attachments, ...extra});
const option = {ownerId:'owner'};

test('image collector uses the actual JPG, PNG and WebP signatures and never includes filenames in results', async () => {
  const names = types.map(([ext]) => 'private-project' + ext);
  const fetchImpl = async (url, opts) => {
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.signal.aborted, false);
    return new Response(types[names.findIndex(name=>url.pathname.endsWith(name))][2]);
  };
  const {images,notices} = await collectDiscordImages(message(names.map(name=>file(name))), {...option, fetchImpl});
  assert.deepEqual(images, types.map(([,mediaType,data])=>({mediaType,data})));
  assert.equal(discordImageSummary(images,notices), '이미지 3장 처리');
});

test('only the HJ upload or an exact freshly fetched same-channel HJ reply is eligible', async () => {
  const reference = {messageId:'12',channelId:'channel',guildId:'guild'};
  const original = message([file()], {id:'12'});
  let previous;
  let downloads = 0;
  const fetchImpl = async () => { downloads++; return new Response(types[1][2]); };
  const fetchReference = async (_current,id) => { assert.equal(id,'12'); return previous; };
  for (previous of [null, {...original,id:'wrong'}, {...original,guildId:'elsewhere'},
    {...original,channel:{id:'elsewhere'}}, {...original,author:{id:'elsewhere'}},
    {...original,author:{id:'owner',bot:true}}, {...original,webhookId:'webhook'}]) {
    assert.deepEqual((await collectDiscordImages(message([],{reference}), {...option, fetchImpl, fetchReference})).images,[]);
  }
  for (const current of [message([file()],{author:{id:'other'}}), message([file()],{webhookId:'webhook'}),
    message([], {reference:{...reference,channelId:'other'}}), message([], {reference:{...reference,guildId:'other'}})]) {
    assert.deepEqual((await collectDiscordImages(current, {...option, fetchImpl, fetchReference:assert.fail})).images,[]);
  }
  assert.equal(downloads,0);
  const channel = {id:'channel',messages:{fetch:async opts=>{
    assert.deepEqual(opts,{message:'12',force:true,cache:false});
    return original;
  }}};
  assert.equal((await collectDiscordImages(message([], {reference,channel}), {...option,fetchImpl})).source,original);
  assert.equal((await collectDiscordImages(message([file()],{reference}), {...option,fetchImpl,fetchReference:assert.fail})).images.length,1);
  assert.equal(downloads,2);
});

test('rejects non-CDN destinations, redirects, HEIC, bad signatures and oversized streams without surfacing metadata', async () => {
  const forged = file('private.png',{url:'https://cdn.discordapp.com.evil.test/attachments/10/11/secret'});
  const malicious = file('malicious.png');
  const heic = file('private.heic');
  const oversized = file('huge.png');
  let cancelled = false;
  const fetchImpl = async url => {
    if(url.pathname.endsWith('malicious.png'))return new Response('<html>no image</html>');
    assert.ok(url.pathname.endsWith('huge.png'));
    return new Response(new ReadableStream({pull(controller){controller.enqueue(new Uint8Array(1024*1024));},cancel(){cancelled=true;}}));
  };
  const {images,notices}=await collectDiscordImages(message([forged,malicious,heic,oversized,file('excluded.png')]),{...option,fetchImpl});
  const summary=discordImageSummary(images,notices);
  assert.match(summary,/0장/);
  assert.match(summary,/4장/);
  assert.match(summary,/5MiB/);
  assert.match(summary,/JPG나 화면 캡처로 올려 주세요/);
  assert.match(summary,/내려받지 못했습니다/);
  assert.match(summary,/JPG, PNG, WebP/);
  assert.doesNotMatch(summary,/secret|private|malicious|https?:/);
  assert.equal(cancelled,true);
  assert.equal(isDiscordImageAttachment(heic),true);
  assert.equal(isDiscordImageAttachment(file('doc.pdf')),false);
  for (const makeResponse of [()=>Response.redirect('https://example.test'),()=>new Response(types[1][2],{headers:{'content-length':String(6*1024*1024)}})]) {
    assert.equal((await collectDiscordImages(message([file()]),{...option,fetchImpl:async()=>makeResponse()})).images.length,0);
  }
});

test('Cap image-only collection leaves current nonimage attachments and limits separate', async () => {
  const current=message([file('first.pdf'),file('second.txt'),file('third.docx'),file('fourth.pdf'),file()]);
  const {images,notices,source}=await collectDiscordImages(current,{...option,imagesOnly:true,
    fetchImpl: async () => new Response(types[1][2]),fetchReference:assert.fail});
  assert.equal(images.length,1);
  assert.deepEqual(notices,[]);
  assert.equal(source,current);
  const onlyPdf=await collectDiscordImages(message([file('doc.pdf')],{reference:{messageId:'12'}}),
    {...option,imagesOnly:true,fetchReference:assert.fail,fetchImpl:assert.fail});
  assert.deepEqual(onlyPdf.images,[]);
  assert.deepEqual(onlyPdf.notices,[]);
  assert.ok(onlyPdf.source);
});
