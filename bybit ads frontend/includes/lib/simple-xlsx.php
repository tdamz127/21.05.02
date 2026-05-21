<?php
/**
 * Minimal XLSX reader (no external deps). Supports basic worksheet read to array.
 * Limitations: reads first sheet; no formula eval; texts/numbers only.
 */
if (!class_exists('Bybit_SimpleXLSX')) {
    class Bybit_SimpleXLSX {
        public static function parse($path, &$error = null) {
            $zip = new ZipArchive();
            if ($zip->open($path) !== true) { $error = 'Cannot open XLSX'; return false; }

            // Shared strings
            $sharedStrings = [];
            if (($idx = $zip->locateName('xl/sharedStrings.xml')) !== false) {
                $xml = simplexml_load_string($zip->getFromIndex($idx));
                if ($xml && isset($xml->si)) {
                    foreach ($xml->si as $si) {
                        $t = '';
                        if (isset($si->t)) $t = (string)$si->t;
                        elseif (isset($si->r)) {
                            foreach ($si->r as $run) { $t .= (string)$run->t; }
                        }
                        $sharedStrings[] = $t;
                    }
                }
            }

            // First worksheet
            $sheetIndex = $zip->locateName('xl/worksheets/sheet1.xml');
            if ($sheetIndex === false) { $error = 'Sheet1 not found'; $zip->close(); return false; }
            $sheetXml = simplexml_load_string($zip->getFromIndex($sheetIndex));
            $zip->close();
            if (!$sheetXml || !isset($sheetXml->sheetData)) { $error = 'Invalid sheet'; return false; }

            $rows = [];
            foreach ($sheetXml->sheetData->row as $row) {
                $r = [];
                foreach ($row->c as $c) {
                    $v = (string)$c->v;
                    $t = (string)$c['t'];
                    if ($t === 's') { // shared string
                        $idx = intval($v);
                        $r[] = $sharedStrings[$idx] ?? '';
                    } else {
                        $r[] = $v;
                    }
                }
                $rows[] = $r;
            }
            return $rows;
        }
    }
}