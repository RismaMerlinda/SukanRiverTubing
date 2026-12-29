<?php

namespace App\Services;

/**
 * Pure-PHP OOXML (.xlsx) generator using built-in zlib (gzdeflate) & XMLWriter.
 * Produces genuine Microsoft Excel workbooks with multiple worksheets, styles,
 * Rupiah currency formatting, AutoFilter, column widths, and native Excel formulas
 * without requiring ext-zip or ext-gd.
 */
class SimpleXlsxWriter
{
    /** @var array<int, array{name:string, rows:array, colWidths:array, autoFilter:?string, freezeRow:int}> */
    protected array $sheets = [];

    public function addSheet(
        string $name,
        array $rows,
        array $colWidths = [],
        ?string $autoFilter = null,
        int $freezeRow = 0
    ): void {
        // Excel worksheet names must be <= 31 chars and omit \ / ? * [ ] :
        $safe = preg_replace('/[\\\\\\/\\?\\*\\[\\]:]/', '-', $name);
        $safe = mb_substr($safe, 0, 31);

        $this->sheets[] = [
            'name' => $safe,
            'rows' => $rows,
            'colWidths' => $colWidths,
            'autoFilter' => $autoFilter,
            'freezeRow' => $freezeRow,
        ];
    }

    public function buildBinary(): string
    {
        $entries = [];

        $entries['[Content_Types].xml'] = $this->buildContentTypes();
        $entries['_rels/.rels'] = $this->buildRootRels();
        $entries['xl/workbook.xml'] = $this->buildWorkbookXml();
        $entries['xl/_rels/workbook.xml.rels'] = $this->buildWorkbookRels();
        $entries['xl/styles.xml'] = $this->buildStylesXml();

        foreach ($this->sheets as $i => $sheet) {
            $idx = $i + 1;
            $entries["xl/worksheets/sheet{$idx}.xml"] = $this->buildSheetXml($sheet);
        }

        return $this->packZip($entries);
    }

    /**
     * Styles index reference:
     * 0 = Default body left
     * 1 = Title dark green white 13pt bold
     * 2 = Subtitle soft green 10pt italic
     * 3 = Table header forest green (#142C1F) white bold centered/left
     * 4 = Body center
     * 5 = Body right currency ("Rp" #,##0)
     * 6 = Total row label bold soft green
     * 7 = Total row currency bold soft green ("Rp" #,##0)
     * 8 = Body bold
     * 9 = Body right integer (#,##0)
     * 10 = Body right percent (0.0%)
     * 11 = Profit positive bold currency
     */
    protected function buildStylesXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
            . '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            . '<numFmts count="3">'
            . '<numFmt numFmtId="164" formatCode="&quot;Rp&quot; #,##0"/>'
            . '<numFmt numFmtId="165" formatCode="#,##0"/>'
            . '<numFmt numFmtId="166" formatCode="0.0%"/>'
            . '</numFmts>'
            . '<fonts count="5">'
            . '<font><sz val="10"/><color rgb="FF18251C"/><name val="Calibri"/></font>'
            . '<font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'
            . '<font><i/><sz val="10"/><color rgb="FF142C1F"/><name val="Calibri"/></font>'
            . '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'
            . '<font><b/><sz val="10"/><color rgb="FF142C1F"/><name val="Calibri"/></font>'
            . '</fonts>'
            . '<fills count="5">'
            . '<fill><patternFill patternType="none"/></fill>'
            . '<fill><patternFill patternType="gray125"/></fill>'
            . '<fill><patternFill patternType="solid"><fgColor rgb="FF142C1F"/></patternFill></fill>'
            . '<fill><patternFill patternType="solid"><fgColor rgb="FFE5F2EA"/></patternFill></fill>'
            . '<fill><patternFill patternType="solid"><fgColor rgb="FF247844"/></patternFill></fill>'
            . '</fills>'
            . '<borders count="2">'
            . '<border><left/><right/><top/><bottom/><diagonal/></border>'
            . '<border>'
            . '<left style="thin"><color rgb="FFC7D6CC"/></left>'
            . '<right style="thin"><color rgb="FFC7D6CC"/></right>'
            . '<top style="thin"><color rgb="FFC7D6CC"/></top>'
            . '<bottom style="thin"><color rgb="FFC7D6CC"/></bottom>'
            . '</border>'
            . '</borders>'
            . '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            . '<cellXfs count="12">'
            // 0: default text with border
            . '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'
            // 1: Banner Title
            . '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>'
            // 2: Banner Subtitle
            . '<xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>'
            // 3: Table Header
            . '<xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
            // 4: Center text
            . '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
            // 5: Rupiah currency
            . '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'
            // 6: Total label
            . '<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>'
            // 7: Total currency
            . '<xf numFmtId="164" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'
            // 8: Bold text
            . '<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>'
            // 9: Right integer
            . '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
            // 10: Percent
            . '<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'
            // 11: Highlight bold currency
            . '<xf numFmtId="164" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'
            . '</cellXfs>'
            . '</styleSheet>';
    }

    protected function buildContentTypes(): string
    {
        $overrides = '';
        foreach ($this->sheets as $i => $_) {
            $idx = $i + 1;
            $overrides .= "<Override PartName=\"/xl/worksheets/sheet{$idx}.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>";
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
            . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            . '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            . '<Default Extension="xml" ContentType="application/xml"/>'
            . '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            . '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            . $overrides
            . '</Types>';
    }

    protected function buildRootRels(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            . '</Relationships>';
    }

    protected function buildWorkbookXml(): string
    {
        $sheetsXml = '';
        foreach ($this->sheets as $i => $s) {
            $idx = $i + 1;
            $name = htmlspecialchars($s['name'], ENT_XML1 | ENT_QUOTES, 'UTF-8');
            $sheetsXml .= "<sheet name=\"{$name}\" sheetId=\"{$idx}\" r:id=\"rId{$idx}\"/>";
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
            . '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            . 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            . "<sheets>{$sheetsXml}</sheets>"
            . '<calcPr calcId="191029" fullCalcOnLoad="1"/>'
            . '</workbook>';
    }

    protected function buildWorkbookRels(): string
    {
        $rels = '';
        foreach ($this->sheets as $i => $_) {
            $idx = $i + 1;
            $rels .= "<Relationship Id=\"rId{$idx}\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet{$idx}.xml\"/>";
        }
        $styleId = count($this->sheets) + 1;
        $rels .= "<Relationship Id=\"rId{$styleId}\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/>";

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            . $rels
            . '</Relationships>';
    }

    protected function buildSheetXml(array $sheet): string
    {
        $xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
            . '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';

        if ($sheet['freezeRow'] > 0) {
            $ySplit = $sheet['freezeRow'];
            $topLeft = 'A' . ($ySplit + 1);
            $xml .= "<sheetViews><sheetView workbookViewId=\"0\"><pane ySplit=\"{$ySplit}\" topLeftCell=\"{$topLeft}\" activePane=\"bottomLeft\" state=\"frozen\"/></sheetView></sheetViews>";
        }

        if (!empty($sheet['colWidths'])) {
            $xml .= '<cols>';
            foreach ($sheet['colWidths'] as $idx => $width) {
                $col = $idx + 1;
                $xml .= "<col min=\"{$col}\" max=\"{$col}\" width=\"{$width}\" customWidth=\"1\"/>";
            }
            $xml .= '</cols>';
        }

        $xml .= '<sheetData>';
        foreach ($sheet['rows'] as $rIdx => $row) {
            $rowNum = $rIdx + 1;
            $ht = $row['height'] ?? 20;
            $xml .= "<row r=\"{$rowNum}\" ht=\"{$ht}\" customHeight=\"1\">";
            foreach ($row['cells'] as $cIdx => $cell) {
                $coord = $this->colLetter($cIdx + 1) . $rowNum;
                $style = (int) ($cell['s'] ?? 0);
                if (isset($cell['f'])) {
                    $formula = htmlspecialchars($cell['f'], ENT_XML1 | ENT_QUOTES, 'UTF-8');
                    $cached = $cell['v'] ?? 0;
                    if (is_numeric($cached)) {
                        $xml .= "<c r=\"{$coord}\" s=\"{$style}\"><f>{$formula}</f><v>{$cached}</v></c>";
                    } else {
                        $xml .= "<c r=\"{$coord}\" s=\"{$style}\" t=\"str\"><f>{$formula}</f><v>" . htmlspecialchars((string) $cached, ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</v></c>";
                    }
                } elseif (isset($cell['n'])) {
                    $num = 0 + $cell['n'];
                    $xml .= "<c r=\"{$coord}\" s=\"{$style}\"><v>{$num}</v></c>";
                } else {
                    $txt = htmlspecialchars((string) ($cell['t'] ?? ''), ENT_XML1 | ENT_QUOTES, 'UTF-8');
                    $xml .= "<c r=\"{$coord}\" s=\"{$style}\" t=\"inlineStr\"><is><t xml:space=\"preserve\">{$txt}</t></is></c>";
                }
            }
            $xml .= '</row>';
        }
        $xml .= '</sheetData>';

        if (!empty($sheet['autoFilter'])) {
            $af = htmlspecialchars($sheet['autoFilter'], ENT_XML1 | ENT_QUOTES, 'UTF-8');
            $xml .= "<autoFilter ref=\"{$af}\"/>";
        }

        $xml .= '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.25" footer="0.25"/>';
        $xml .= '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>';
        $xml .= '</worksheet>';

        return $xml;
    }

    protected function colLetter(int $col): string
    {
        $str = '';
        while ($col > 0) {
            $mod = ($col - 1) % 26;
            $str = chr(65 + $mod) . $str;
            $col = intdiv($col - 1, 26);
        }
        return $str;
    }

    protected function packZip(array $files): string
    {
        $data = '';
        $central = '';
        $offset = 0;

        $dt = getdate();
        $dosTime = (($dt['hours'] << 11) | ($dt['minutes'] << 5) | ($dt['seconds'] >> 1)) & 0xFFFF;
        $dosDate = ((($dt['year'] - 1980) << 9) | ($dt['mon'] << 5) | $dt['mday']) & 0xFFFF;

        foreach ($files as $name => $content) {
            $crc = crc32($content) & 0xFFFFFFFF;
            $uncLen = strlen($content);
            $comp = gzdeflate($content, 6);
            $compLen = strlen($comp);
            $nameLen = strlen($name);

            $localHeader = pack(
                'VvvvvvVVVvv',
                0x04034B50,
                20,       // version needed
                0x0800,   // UTF-8 filename flag
                8,        // deflate
                $dosTime,
                $dosDate,
                $crc,
                $compLen,
                $uncLen,
                $nameLen,
                0
            );

            $data .= $localHeader . $name . $comp;

            $centralHeader = pack(
                'VvvvvvvVVVvvvvvVV',
                0x02014B50,
                20,
                20,
                0x0800,
                8,
                $dosTime,
                $dosDate,
                $crc,
                $compLen,
                $uncLen,
                $nameLen,
                0,
                0,
                0,
                0,
                0,
                $offset
            );

            $central .= $centralHeader . $name;
            $offset += strlen($localHeader) + $nameLen + $compLen;
        }

        $count = count($files);
        $endRecord = pack(
            'VvvvvVVv',
            0x06054B50,
            0,
            0,
            $count,
            $count,
            strlen($central),
            $offset,
            0
        );

        return $data . $central . $endRecord;
    }
}
