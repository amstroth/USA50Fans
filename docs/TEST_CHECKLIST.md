# Manual verification checklist

- [ ] Home loads on desktop, iPhone-size mobile, Android-size mobile; bottom navigation works.
- [ ] Guest can view Home, Collection, Community, Events, Shop, Fansites and message previews.
- [ ] New account registers, then can sign out and sign in again.
- [ ] Publish a short text post from Social, edit it and open it on My Page. Check hashtags, comments and reposts. Linked posts still show their original media.
- [ ] From Messages → Friends, find an account without posts. Check request, cancellation, decline and acceptance in two separate sessions. Following alone must not enable chat.
- [ ] Send a direct message and start a group with two friends. Check unread counts, reload, scrolling to earlier messages, leaving, removing friends and blocking. An unrelated fan cannot view either chat.
- [ ] Report one message and check the management queue shows only the reported text. Confirm history persists after restarting with the same DATA_DIR (retain fan-chats.sqlite alongside the account store).
- [ ] Open Idol Profiles at phone and desktop widths. Switch teams, browse the gallery and open the idol’s social profile and official messages.
- [ ] Collection shows starter R/SR cards, locked cards and progress accurately.
- [ ] A demo pull costs 300 test STARS; pulling different rarities updates the album.
- [ ] At pull 30 the remaining missing cards are granted, album is 100%, and free-set preview unlocks.
- [ ] Refilling test STARS does not purchase anything.
- [ ] Attempting to list an only copy for trading is rejected; listing an extra duplicate works.
- [ ] Exchanging duplicates cannot remove the other fan's last copy.
- [ ] Physical set order preview is rejected until the album is complete.
- [ ] After first preview order, the second is rejected until 90 days elapse.
- [ ] Demo physical pack code works once, then becomes invalid.
- [ ] Posting a fan edit with an Instagram/TikTok URL creates a shared feed post with outbound link.
- [ ] Community post report appears in management dashboard.
- [ ] Fansite applicant must provide camera gear, portfolio link and description.
- [ ] Admin can approve/reject a fansite. Approved fansite appears in the Community tab and receives votes.
- [ ] Replies to member messages are gated in free mode; subscriber preview remains demo-only.
- [ ] Management publishes announcements after successful admin login.
- [ ] No payment or order button claims to have processed a real purchase.
- [ ] Railway volume persistence survives redeployment with `DATA_DIR=/data` and stable `SESSION_SECRET`.

The automated API smoke suite can be run with `npm test`.

## Automated browser checks

Run `npm install` and `npx playwright install chromium` once, then `npm run test:ui`.
To use an existing Chromium installation, set `CHROME_BIN` to its executable path.
The suite builds React, starts a local server with a temporary data directory and
blocks external requests. It covers both mobile headers, fan messaging, diaries,
official posts, the Social feed and pack selection. Check real social embeds and
iOS safe areas on a device separately.
