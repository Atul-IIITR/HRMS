# Business Rules — Leave Engine (Hinglish)

Ye document leave ke saare rules **simple Hinglish** mein explain karta hai, actual code
identifiers ke saath. Interview mein yahi sabse important hai, isliye har rule ke saath ek
practical example diya hai.

Code references:
- Pure functions: [`backend/src/modules/leave/leave.engine.ts`](../backend/src/modules/leave/leave.engine.ts)
- Working-day math: [`backend/src/utils/date.ts`](../backend/src/utils/date.ts)
- Transactional service: [`backend/src/modules/leave/leave.service.ts`](../backend/src/modules/leave/leave.service.ts)
- Constants: [`backend/src/constants/leave-rules.ts`](../backend/src/constants/leave-rules.ts)

---

## 1. Casual leave (CL) — monthly accrual

**Rule:** 12 din/saal, har mahine **1 din credit**, carry-forward nahi. Future months abhi
credited nahi hote — matlab employee aane wale mahine ki CL pehle se use nahi kar sakta.

**Function:** `casualEntitlement(joiningDate, leaveYear, asOf)`

```
agar leaveYear < currentYear  -> 12 (poora saal complete, accounting ke liye)
agar leaveYear > currentYear  -> 0  (future year, abhi kuch credit nahi)
warna (current year):
   startMonth = (joining isi saal?) ? joining ka month : 1
   months     = currentMonth - startMonth + 1
   entitlement = clamp(months, 0, 12)
```

**Example:** Employee 2020 mein join hua. Aaj March 2026 hai →
`casualEntitlement = 3` (Jan, Feb, March). December aane par 12 ho jayega.

## 2. Sick leave (SL) — annual, pro-rata for joiners

**Rule:** 8 din/saal, **1 January ko ek saath credit**. Beech saal join karne wale ko pro-rata
milta hai. Carry-forward nahi.

**Function:** `sickEntitlement(joiningDate, leaveYear)`

```
agar joinYear < leaveYear  -> 8
agar joinYear > leaveYear  -> 0
warna: eligibleMonths = 12 - joiningMonth + 1   (joining month bhi count)
       entitlement    = floor(8 * eligibleMonths / 12)
```

**Example:** July 2026 mein join → eligibleMonths = 6 → `floor(8*6/12) = 4` sick days.
December join → `floor(8*1/12) = 0`.

## 3. Working-day calculation

**Rule:** start aur end **inclusive**. Saturday, Sunday aur holidays exclude. Agar holiday
weekend pe aa gaya to **double count nahi** hota (har din sirf ek baar exclude).

**Function:** `countWorkingDays(start, end, holidayKeys)` — holidays MongoDB se aate hain
(`getHolidayKeySet`), hardcode nahi.

**Example:** 21 Dec 2026 (Mon) → 28 Dec 2026 (Mon):
- Days: 21,22,23,24 (working), 25 = Christmas (holiday), 26–27 (weekend), 28 (working)
- **Working days = 5**. (Ye live API test se verify kiya gaya hai.)

Reject hone wale cases: end < start (`INVALID_DATE_RANGE`), cross-year range
(`CROSS_YEAR_RANGE`), start joining se pehle (`BEFORE_JOINING_DATE`), zero working days
(`ZERO_WORKING_DAYS`).

## 4. Overlap detection

**Rule:** ek request kisi aur **pending ya approved** request ke saath overlap nahi kar sakti.
Dono leave types ke beech check hota hai. Rejected/cancelled requests block nahi karte.

**Condition (inclusive):** `existing.start <= requested.end && existing.end >= requested.start`
(`rangesOverlap`). Overlap mila to `409 OVERLAPPING_LEAVE`.

## 5. Dynamic balance

Hum koi mutable counter maintain **nahi** karte. Balance har baar leave records se nikalta hai
(`computeBalances`, MongoDB aggregation):

```
Available = Entitlement − Approved days − Pending days
```

- Pending request turant balance **reserve** karta hai.
- Approval reserved ko used mein convert karta hai — **double deduction nahi** hoti
  (kyunki formula mein request pehle pending tha, ab approved; total same).
- Reject/Cancel reserved/used **wapas** kar dete hain.
- Available kabhi negative nahi hota (`Math.max(0, …)`).

**Example (CL available 12):**

| Step | Approved | Pending | Available |
|---|---|---|---|
| Start | 0 | 0 | 12 |
| Apply 2 din (pending) | 0 | 2 | **10** |
| Approve | 2 | 0 | **10** |
| (ya) Reject/Cancel | 0 | 0 | **12** |

Ye exact behavior `tests/integration/leave-lifecycle.test.ts` mein locked hai.

## 6. Status transitions

```
PENDING  → APPROVED | REJECTED | CANCELLED
APPROVED → CANCELLED
REJECTED, CANCELLED → (terminal)
```

Invalid transition `400 INVALID_TRANSITION` deta hai. Transition **conditional update**
(`findOneAndUpdate({_id, status: from})`) se hota hai — isliye do log ek saath approve/reject
karein to sirf ek apply hota hai, dusra `409 STALE_LEAVE_STATE` (balance kabhi corrupt nahi).

**Cancellation timing (decision):** PENDING kabhi bhi cancel. APPROVED sirf tab jab leave
**start hone se pehle** hai (startDate > today). Warna `CANCEL_WINDOW_CLOSED`.

**Self-review block:** koi bhi (HR bhi) apni leave approve/reject nahi kar sakta (`SELF_REVIEW`).
Manager sirf apne **direct reports** ki (`NOT_YOUR_REPORT`).

## 7. Concurrency — transactions + write-conflict

Leave ke saare writes MongoDB **transaction** mein chalte hain (`withTransaction`, jo
TransientTransactionError/WriteConflict pe bounded retry karta hai).

Do alag requests alag documents insert karti hain, isliye transaction akele overlap/overdraw
race ko nahi rokta. Isliye hum har leave operation mein **same employee document** pe
`$inc: { leaveVersion: 1 }` karte hain — isse ek hi employee ke concurrent operations usi
document pe **write-conflict** karte hain aur serialize ho jaate hain. Jo haar jaata hai wo
retry karke **committed** state dobara padhta hai.

**Guarantee (tested in `leave-concurrency.test.ts`):**
- 6 concurrent applies, entitlement 4 → **4 se zyada kabhi succeed nahi**, available ≥ 0.
- Same range do baar ek saath → **sirf ek** succeed (overlap hold karta hai).
- Approve + reject ek saath → **sirf ek** apply hota hai.

Agar replica set na ho to transaction unavailable hoga aur operation `503 TRANSACTIONS_UNAVAILABLE`
(setup help ke saath) deta hai — silently unsafe write **kabhi nahi** hoti.

## 8. Date & timezone

- Date-only fields = **UTC midnight** (`parseBusinessDate`). Weekend/holiday sab UTC pe.
- "Aaj" ka decision company timezone se (`todayBusinessDate(COMPANY_TIMEZONE)`, default Asia/Kolkata).
- System timestamps (createdAt, reviewedAt) real UTC instants rehte hain (Mongoose timestamps).
- Cross-year leave allowed nahi — har calendar year ke liye alag request.

---

### Assessment requirement vs implementation assumption

| Brief ne kaha (requirement) | Humne decide kiya (assumption, documented) |
|---|---|
| CL 12/yr, 1/month, no carry-forward | Future months credited nahi; accrual joining+current month se derive |
| SL 8/yr, credited 1 Jan, pro-rata joiners | Pro-rata = `floor(8*eligibleMonths/12)`, joining month counted, no carry-forward |
| Cancel/reject returns days | Approved cancel sirf start se pehle; self-review sabke liye block |
| Pro-rated mid-year balance | Rounding floor, calendar year basis |
