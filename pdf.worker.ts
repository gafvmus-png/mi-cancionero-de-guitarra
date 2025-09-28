
import { jsPDF } from 'jspdf';
import { parseChordPro, extractUniqueChords } from './services/chordproService';
import { CHORD_DATA } from './services/chordService';
import { UI_STRINGS } from './constants/es';

self.onmessage = (event: MessageEvent) => {
    const { content, title, artist, options } = event.data;
    const { columns, includeDiagrams } = options;

    try {
        const pdf = new jsPDF();
        const parsedSong = parseChordPro(content);
        
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(18);
        pdf.text(title, 20, 20);
        
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(12);
        pdf.text(`por ${artist}`, 20, 28);

        const pageHeight = pdf.internal.pageSize.height;
        const pageWidth = pdf.internal.pageSize.width;
        const margin = 20;
        const colWidth = (pageWidth - margin * 2 - (columns - 1) * 10) / columns;
        const colGutter = columns > 1 ? 10 : 0;
        
        let y = 40;
        let col = 1;
        let x = margin;

        const checkPageBreak = (needed = 10) => {
            if (y > pageHeight - margin - needed) {
                if (columns === 2 && col === 1) {
                    col = 2;
                    x = margin + colWidth + colGutter;
                    y = 40;
                } else {
                    pdf.addPage();
                    col = 1;
                    x = margin;
                    y = margin;
                }
            }
        }
        
        for (const line of parsedSong.lines) {
            checkPageBreak(10);
            if (line.type === 'empty') { y += 5; continue; }
            if (line.type === 'comment') {
                pdf.setFont('helvetica', 'italic');
                pdf.setFontSize(9);
                const splitText = pdf.splitTextToSize(line.text, colWidth);
                pdf.text(splitText, x, y);
                y += (splitText.length * 4);
                continue;
            }

            if (line.type === 'lyric' && line.segments) {
                let currentX = x;
                const allChordsOnly = line.segments.every(seg => seg.chord && !seg.lyric?.trim());

                if (allChordsOnly) {
                    line.segments.forEach(segment => {
                        const chord = segment.chord || '';
                        pdf.setFont('courier', 'bold');
                        pdf.setFontSize(10);
                        const chordWidth = pdf.getStringUnitWidth(chord) * 10 / pdf.internal.scaleFactor;
                        const segmentWidth = chordWidth + 3;
                        
                        if (currentX + segmentWidth > x + colWidth) {
                            y += 10;
                            checkPageBreak(10);
                            currentX = x;
                        }
                        pdf.text(chord, currentX, y);
                        currentX += segmentWidth;
                    });
                } else {
                    line.segments.forEach(segment => {
                        const chord = segment.chord || '';
                        const lyric = segment.lyric || '';
                        const isBold = segment.isBold || false;
                        const tokens = lyric.split(/(\s+)/).filter(Boolean);
                        let firstTokenInSegment = true;
                        for (const token of tokens) {
                            const isWord = token.trim().length > 0;
                            const tokenChord = (firstTokenInSegment && isWord) ? chord : '';
                            pdf.setFont('courier', 'bold');
                            pdf.setFontSize(10);
                            const tokenChordWidth = pdf.getStringUnitWidth(tokenChord) * 10 / pdf.internal.scaleFactor;
                            pdf.setFont('courier', isBold ? 'bold' : 'normal');
                            pdf.setFontSize(10);
                            const tokenLyricWidth = pdf.getStringUnitWidth(token) * 10 / pdf.internal.scaleFactor;
                            const tokenWidth = Math.max(tokenChordWidth, tokenLyricWidth);
                            if (isWord && (currentX + tokenWidth > x + colWidth)) {
                                y += 10;
                                checkPageBreak(10);
                                currentX = x;
                            }
                            if(tokenChord) {
                                pdf.setFont('courier', 'bold');
                                pdf.setFontSize(10);
                                pdf.text(tokenChord, currentX, y);
                            }
                            if(token) {
                                pdf.setFont('courier', isBold ? 'bold' : 'normal');
                                pdf.setFontSize(10);
                                pdf.text(token, currentX, y + 5);
                            }
                            currentX += tokenWidth;
                            if (isWord) firstTokenInSegment = false;
                        }
                    });
                }
                y += 10;
            }
        }

        const availableChords = extractUniqueChords(content).filter(c => CHORD_DATA[c]);
        if (includeDiagrams && availableChords.length > 0) {
            checkPageBreak(50); // Check if there's enough space for chord section title
            if (y > pageHeight / 2) {
                pdf.addPage();
                y = margin;
            } else {
                y += 15; // Space after song content
            }

            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(14);
            pdf.text(UI_STRINGS.CHORDS_TITLE, margin, y);
            y += 10;
            const isBarre = (pos: (number | 'x' | 0)[]) => {
                const fretted = pos.filter(p => typeof p === 'number' && p > 0) as number[];
                if (fretted.length < 3) return null;
                const minFret = Math.min(...fretted);
                if (minFret === 0) return null;
                const notesOnMinFret = pos.filter(p => p === minFret).length;
                if (notesOnMinFret < 2) return null;
                const first = pos.indexOf(minFret);
                const last = pos.lastIndexOf(minFret);
                if ((last - first) <= 2) return null;
                let isPlausibleBarre = true;
                for (let i = first; i <= last; i++) {
                    const stringFret = pos[i];
                    if (stringFret === 'x' || stringFret === 0 || (typeof stringFret === 'number' && stringFret < minFret)) {
                        isPlausibleBarre = false;
                        break;
                    }
                }
                return isPlausibleBarre ? { fret: minFret, from: first, to: last } : null;
            }
            const drawChordDiagramPDF = (
                pdfInstance: jsPDF, name: string, shape: typeof CHORD_DATA[string], x: number, y: number
            ) => {
                const FRET_COUNT = 5, STRING_COUNT = 6, FRET_HEIGHT = 6, STRING_SPACING = 4, DOT_RADIUS = 1;
                const diagramWidth = (STRING_COUNT - 1) * STRING_SPACING;
                const diagramHeight = FRET_COUNT * FRET_HEIGHT;
                pdfInstance.setFont('helvetica', 'bold');
                pdfInstance.setFontSize(8);
                pdfInstance.text(name, x + diagramWidth / 2, y - 2, { align: 'center' });
                const startX = x, startY = y + 4;
                pdfInstance.setFont('helvetica', 'normal');
                pdfInstance.setFontSize(6);
                if (shape.baseFret > 1) pdfInstance.text(`${shape.baseFret}`, startX - 2, startY + FRET_HEIGHT * 0.8, { align: 'right' });
                pdfInstance.setLineWidth(0.2);
                for (let i = 0; i <= FRET_COUNT; i++) pdfInstance.line(startX, startY + i * FRET_HEIGHT, startX + diagramWidth, startY + i * FRET_HEIGHT);
                pdfInstance.setLineWidth(0.5);
                pdfInstance.line(startX, startY, startX + diagramWidth, startY);
                pdfInstance.setLineWidth(0.2);
                for (let i = 0; i < STRING_COUNT; i++) pdfInstance.line(startX + i * STRING_SPACING, startY, startX + i * STRING_SPACING, startY + diagramHeight);
                const barre = isBarre(shape.positions);
                if (barre) {
                    const barreY = startY + (barre.fret - shape.baseFret + 1) * FRET_HEIGHT - FRET_HEIGHT / 2;
                    const barreX = startX + barre.from * STRING_SPACING;
                    const barreWidth = (barre.to - barre.from) * STRING_SPACING;
                    pdfInstance.rect(barreX - DOT_RADIUS, barreY - DOT_RADIUS, barreWidth + 2 * DOT_RADIUS, 2 * DOT_RADIUS, 'F');
                }
                shape.positions.forEach((pos, i) => {
                    const stringX = startX + i * STRING_SPACING;
                    if (pos === 'x') pdfInstance.text('x', stringX - 0.5, startY - 1);
                    else if (pos === 0) pdfInstance.circle(stringX, startY - 2, DOT_RADIUS - 0.2, 'S');
                    else if (typeof pos === 'number' && pos >= shape.baseFret) {
                        if (barre && pos === barre.fret) return;
                        const fretY = startY + (pos - shape.baseFret + 1) * FRET_HEIGHT - FRET_HEIGHT / 2;
                        pdfInstance.circle(stringX, fretY, DOT_RADIUS, 'F');
                    }
                });
            };
            let xPosition = margin;
            const diagramBlockWidth = 25, diagramBlockHeight = 38;
            const diagramsPerLine = Math.floor((pageWidth - margin * 2 + 5) / diagramBlockWidth);

            for (let i = 0; i < availableChords.length; i++) {
                const chordName = availableChords[i];
                if (i > 0 && i % diagramsPerLine === 0) {
                    xPosition = margin;
                    y += diagramBlockHeight;
                }
                if (y > pageHeight - margin - diagramBlockHeight) {
                    pdf.addPage();
                    y = margin;
                    xPosition = margin;
                }
                drawChordDiagramPDF(pdf, chordName, CHORD_DATA[chordName], xPosition, y);
                xPosition += diagramBlockWidth;
            }
        }
        
        const pdfBlob = pdf.output('blob');
        self.postMessage(pdfBlob);
    } catch (error) {
        console.error('PDF Worker Error:', error);
        // Optionally, post an error message back to the main thread
        self.postMessage({ error: (error as Error).message });
    }
};
