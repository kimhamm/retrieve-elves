# The Retrieve Elves — Voice Script (about 90 seconds)

8 slides, one narration block per slide. Read the English aloud (or feed it to TTS); the Korean line under each block is a translation for checking meaning only.
Slide file: `retrieve-elves_slides.html` (`?s=N` opens slide N).

---

## 1 · Cover — The Retrieve Elves (0:00–0:08)
> A blizzard. A sleigh crash. Santa is hurt, the workshop goes dark, and the hospital bill arrives.

눈보라, 썰매 사고. 산타가 다치고 작업장은 불이 꺼지고, 병원비 청구서가 날아온다.

## 2 · The bill — $6,200, $4,650 wrong (0:08–0:20)
> Six thousand two hundred dollars. But four thousand six hundred fifty of it is wrong: a duplicate MRI, physical therapy that should have been covered, and an emergency visit that was wrongly denied. The fair co-pay? We leave it alone.

6,200달러. 그중 4,650달러가 잘못 청구됐다: 중복 MRI, 보장돼야 할 물리치료, 부당하게 거절된 응급실. 정당한 본인부담금은 건드리지 않는다.

## 3 · The team (0:20–0:31)
> So Santa hands it to Jimmy, the Head Elf. Jimmy runs three specialists: the Bill Scanner Elf reads the bill and the coverage, the Claim Runner Elf calls the insurer, and the Audit Elf checks every move.

산타는 헤드 엘프 지미에게 맡긴다. 지미 아래 세 전문가: 청구서와 보장 내역을 읽는 Bill Scanner Elf, 보험사에 전화하는 Claim Runner Elf, 모든 행동을 점검하는 감사 엘프.

## 4 · 1Password — secrets go to the door (0:31–0:45)
> Here's the catch: to do this, the elves need Santa's medical records and insurer login. They never see them. 1Password delivers each secret straight to the door at runtime. The elf only ever holds a masked card.

핵심: 이 일을 하려면 산타의 의료 기록과 보험사 로그인이 필요하다. 엘프는 그걸 보지 않는다. 1Password가 실행 순간 비밀을 문에 바로 전달하고, 엘프 손에는 가린 카드만 있다.

## 5 · The order — Read, approve, write (0:45–0:55)
> And nothing gets written without Santa's yes. Read first, with a read-only lock. Santa approves. Only then does the write lock open.

산타의 승인 없이는 아무것도 쓰지 않는다. 먼저 읽기 전용으로 읽고, 산타가 승인하고, 그다음에야 쓰기 자물쇠가 열린다.

## 6 · The twist — denied, learned, asked again (0:55–1:12)
> Two disputes go through. The emergency claim doesn't: denied, out-of-network. The Audit Elf replays the call and finds what was missing: emergency care counts as in-network, even at an out-of-network ER. That becomes a new rule. It's a new argument, so Jimmy asks Santa again. Approved. Fourteen hundred dollars back.

두 건은 통과. 응급실 건은 "비네트워크"라며 거절. 감사 엘프가 통화를 다시 돌려 빠진 걸 찾는다: 응급은 비네트워크 병원이어도 네트워크와 똑같이 보장된다. 이게 새 규칙이 된다. 새 근거니까 지미가 산타에게 다시 묻는다. 승인. 1,400달러 회수.

## 7 · The result (1:12–1:22)
> Four thousand six hundred fifty dollars, projected. Past the goal. Three audits pass: accuracy, order, and zero leaks. The workshop lights up.

예상 회수액 4,650달러, 목표 초과. 감사 세 가지(정확성·순서·유출 0) 통과. 작업장에 불이 켜진다.

## 8 · Why it matters (1:22–1:30)
> Zero secrets seen. Zero patient data leaked. Zero writes without approval. Your money back, not your secrets. Merry Christmas.

본 비밀 0, 새어 나간 환자 정보 0, 승인 없는 쓰기 0. 돈은 돌려받고, 비밀은 지킨다. 메리 크리스마스.

---

### Notes
- About 215 words, roughly 90 seconds at a calm pace.
- Amounts are **projected recovery** from synthetic data (the slide 8 sub says so).
- The emergency-care rule follows the SBC / No Surprises Act idea, but the exact clause wording is unverified. Keep the line general, as written.
