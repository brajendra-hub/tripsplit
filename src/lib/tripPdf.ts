import { formatMoney } from "@/lib/engine";
import { CATEGORY_META, TRAVEL_MODE_META } from "@/components/shared/constants";
import type { TripSnapshot } from "@/lib/tripService";

function formatPdfCurrency(amountMinor: number, currency: string): string {
    return formatMoney(amountMinor, currency).replace(/₹\s*/g, "INR ");
}

function escapePdfText(text: string): string {
    return text
        .replace(/[^\x20-\x7E]/g, " ")
        .replace(/\\/g, "\\\\")
        .replace(/\(/g, "\\(")
        .replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
        if (!current) {
            current = word;
        } else if (current.length + 1 + word.length <= maxChars) {
            current += ` ${word}`;
        } else {
            lines.push(current);
            current = word;
        }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [""];
}

export function downloadSettledTripPdf(snap: TripSnapshot): void {
    const { trip, members, stops, expenses, analytics, settlement, rawDebts } = snap;
    const memberMap = new Map(members.map((m) => [m.id, m]));

    const pageWidth = 595;
    const pageHeight = 842;
    const margin = 42;
    let y = pageHeight - margin;

    const pages: string[][] = [[]];
    let currentOps = pages[0];

    const ensureSpace = (needed: number) => {
        if (y - needed < margin) {
            currentOps = [];
            pages.push(currentOps);
            y = pageHeight - margin;
        }
    };

    const addLine = (
        text: string,
        opts?: { size?: number; bold?: boolean; indent?: number; color?: string; spaceAfter?: number }
    ) => {
        const size = opts?.size ?? 10;
        const indent = opts?.indent ?? 0;
        const font = opts?.bold ? "/F2" : "/F1";
        const color = opts?.color ?? "0.06 0.09 0.16";
        const spaceAfter = opts?.spaceAfter ?? size + 5;

        ensureSpace(spaceAfter);
        currentOps.push(
            `BT ${font} ${size} Tf ${color} rg ${(margin + indent).toFixed(1)} ${y.toFixed(
                1
            )} Td (${escapePdfText(text)}) Tj ET`
        );
        y -= spaceAfter;
    };

    const addSection = (title: string) => {
        ensureSpace(32);
        y -= 8;
        currentOps.push(
            `0.10 0.06 0.42 rg ${margin} ${(y - 3).toFixed(1)} 4 14 re f`
        );
        addLine(title, { size: 12, bold: true, indent: 10, color: "0.10 0.06 0.42", spaceAfter: 18 });
    };

    // Header Banner
    currentOps.push(
        `0.10 0.06 0.42 rg ${margin} ${(y - 64).toFixed(1)} ${pageWidth - margin * 2} 68 re f`
    );
    y -= 22;
    addLine(trip.name, { size: 16, bold: true, indent: 14, color: "1 1 1", spaceAfter: 16 });
    addLine(
        `${trip.origin} -> ${trip.destination}  |  ${trip.startDate} to ${trip.endDate}  |  ${trip.baseCurrency}`,
        { size: 9.5, indent: 14, color: "0.89 0.91 0.94", spaceAfter: 14 }
    );
    addLine(
        `Status: SETTLED${trip.closedAt ? ` (${trip.closedAt.slice(0, 10)})` : ""}  |  Join Code: ${trip.joinCode
        }`,
        { size: 9.5, indent: 14, color: "1.0 0.65 0.30", spaceAfter: 24 }
    );

    // 1. Financial Summary
    addSection("1. End-of-Trip Financial Summary");
    addLine(`Total Trip Cost: ${formatPdfCurrency(analytics.totalSpendMinor, trip.baseCurrency)}`, {
        bold: true,
        indent: 6,
    });
    addLine(
        `Per-Person Average: ${formatPdfCurrency(analytics.perPersonAverageMinor, trip.baseCurrency)}`,
        { indent: 6 }
    );
    addLine(
        `Fixed vs. Dynamic Spend: ${formatPdfCurrency(
            analytics.fixedSpendMinor,
            trip.baseCurrency
        )} / ${formatPdfCurrency(analytics.dynamicSpendMinor, trip.baseCurrency)}`,
        { indent: 6 }
    );
    addLine(
        `Planned Budget: ${trip.plannedBudgetMinor
            ? formatPdfCurrency(trip.plannedBudgetMinor, trip.baseCurrency)
            : "Not Set"
        }`,
        { indent: 6 }
    );
    addLine(
        `Transfers Minimized: ${rawDebts.length} raw debts -> ${settlement.length} optimal transfers`,
        { indent: 6 }
    );

    // 2. Minimized Settlement Plan
    addSection("2. Minimized Settlement Plan");
    if (settlement.length === 0) {
        addLine("Everyone is already settled. Zero transfers needed.", {
            indent: 6,
            color: "0.09 0.64 0.29",
        });
    } else {
        for (const t of settlement) {
            const from = memberMap.get(t.from);
            const to = memberMap.get(t.to);
            const upi = to?.upiId ? ` (UPI: ${to.upiId})` : "";
            const status = t.isPaid ? "[PAID]" : "[PENDING]";
            addLine(
                `${from?.displayName ?? "Member"} pays ${to?.displayName ?? "Member"}${upi}: ${formatPdfCurrency(
                    t.amountMinor,
                    trip.baseCurrency
                )} ${status}`,
                { bold: true, indent: 6 }
            );
        }
    }

    // 3. Paid vs Consumed
    addSection("3. Member Spend: Paid vs. Consumed");
    for (const mb of analytics.memberBreakdown) {
        const m = memberMap.get(mb.memberId);
        const netPrefix = mb.netMinor > 0 ? "+" : "";
        const windowStr = m?.leftOn ? `joined ${m.joinedOn}, left ${m.leftOn}` : `joined ${m?.joinedOn ?? ""}`;
        addLine(
            `${m?.displayName ?? "Member"} (${m?.role ?? "member"}, ${windowStr}) — Paid: ${formatPdfCurrency(
                mb.paidMinor,
                trip.baseCurrency
            )} | Consumed: ${formatPdfCurrency(mb.consumedMinor, trip.baseCurrency)} | Net: ${netPrefix}${formatPdfCurrency(
                mb.netMinor,
                trip.baseCurrency
            )}`,
            { indent: 6, size: 9.5 }
        );
    }

    // 4. Category Breakdown
    addSection("4. Category-Wise Breakdown");
    if (analytics.categoryBreakdown.length === 0) {
        addLine("No expenses recorded.", { indent: 6 });
    } else {
        for (const c of analytics.categoryBreakdown) {
            const label = CATEGORY_META[c.category]?.label ?? c.category;
            addLine(
                `${label} (${c.count} items): ${formatPdfCurrency(c.amountMinor, trip.baseCurrency)} (${c.percent
                }%)`,
                { indent: 6, size: 9.5 }
            );
        }
    }

    // 5. Day-Wise Spending Trend
    addSection("5. Day-Wise Spending Trend");
    const daysToPrint = analytics.dayWiseSpend.filter(
        (d) => d.amountMinor > 0 || analytics.dayWiseSpend.length <= 15
    );
    for (const d of daysToPrint) {
        addLine(
            `${d.dayLabel} (${d.date}) — Day Spend: ${formatPdfCurrency(
                d.amountMinor,
                trip.baseCurrency
            )} | Cumulative: ${formatPdfCurrency(d.cumulativeMinor, trip.baseCurrency)}`,
            { indent: 6, size: 9.5 }
        );
    }

    // 6. Multi-Stop Route & Schedule
    addSection("6. Multi-Stop Route & Time/Budget Plan");
    stops.forEach((s, idx) => {
        const modeLabel =
            idx < stops.length - 1
                ? ` -> [${TRAVEL_MODE_META[s.modeToNext]?.label ?? s.modeToNext}]`
                : " (Destination)";
        const stayLabel =
            s.stayMinutes && s.stayMinutes >= 1440
                ? ` (${Math.round(s.stayMinutes / 1440)}d)`
                : s.stayMinutes
                    ? ` (${s.stayMinutes}m)`
                    : "";
        addLine(`${idx + 1}. ${s.name}${stayLabel}${modeLabel}`, {
            bold: true,
            indent: 6,
            size: 9.5,
            spaceAfter: 13,
        });
        if (s.notes) {
            for (const wrapped of wrapText(s.notes, 88)) {
                addLine(wrapped, { indent: 16, size: 8.5, color: "0.28 0.33 0.41", spaceAfter: 12 });
            }
        }
    });

    // 7. Itemized Expense Ledger
    addSection("7. Itemized Expense Ledger");
    for (const exp of expenses) {
        const payer = memberMap.get(exp.paidBy)?.displayName ?? "Member";
        const splitNames = Object.keys(exp.shares)
            .map((id) => memberMap.get(id)?.displayName ?? "Member")
            .join(", ");
        addLine(
            `${exp.spentOn} | ${exp.title}${exp.isFixed ? " [Fixed]" : ""} — ${formatPdfCurrency(
                exp.amountMinor,
                trip.baseCurrency
            )}`,
            { bold: true, indent: 6, size: 9.5, spaceAfter: 12 }
        );
        for (const wrapped of wrapText(
            `Paid by ${payer} | Category: ${exp.category} | Split (${exp.splitType}): ${splitNames}`,
            90
        )) {
            addLine(wrapped, { indent: 14, size: 8.5, color: "0.39 0.45 0.55", spaceAfter: 12 });
        }
    }

    // Assemble valid PDF 1.4 document
    const objects: string[] = [];
    const addObj = (body: string): number => {
        objects.push(body);
        return objects.length;
    };

    const catalogId = addObj(""); // 1
    const pagesId = addObj(""); // 2
    const fontRegularId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"); // 3
    const fontBoldId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"); // 4

    const pageObjIds: number[] = [];
    for (const ops of pages) {
        const stream = ops.join("\n");
        const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
        const pageId = addObj(
            `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
        );
        pageObjIds.push(pageId);
    }

    objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageObjIds
        .map((id) => `${id} 0 R`)
        .join(" ")}] /Count ${pageObjIds.length} >>`;

    let pdf = "%PDF-1.4\n";
    const offsets: number[] = [0];
    for (let i = 0; i < objects.length; i++) {
        offsets.push(pdf.length);
        pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    }

    const xrefPos = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += "0000000000 65535 f \n";
    for (let i = 1; i <= objects.length; i++) {
        pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

    const blob = new Blob([pdf], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const slug = trip.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    link.href = url;
    link.download = `${slug || "tripsplit"}-settled-report.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}