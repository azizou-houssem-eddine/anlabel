/**
 * Canvas Toolbar Component
 * Tools: Add Text, TextBox, Barcode, QR Code, Shapes, Image, Align, Distribute, Zoom, Undo, Redo.
 */

import React, { useRef } from 'react';
import {
  Type,
  SquareDashedBottomCode,
  QrCode,
  Barcode,
  Square,
  Circle,
  Slash,
  Image as ImageIcon,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Trash2,
  Copy,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  Grid,
  FolderOpen,
  Save,
  Sliders,
  Database,
  Printer,
  Monitor,
  History,
  RotateCw,
  Eye,
} from 'lucide-react';
import { useCanvasStore } from '../store/canvasStore';
import { createDefaultText, createDefaultTextBox } from '../text/TextDefaults';
import { LabelObject } from '../types';
import { SheetMediaDialog } from '../../media/components/SheetMediaDialog';
import { RollMediaDialog } from '../../media/components/RollMediaDialog';
import { ErrorBoundary } from '../../ErrorBoundary';
import { openTemplateFileDialog, saveTemplateFileDialog } from '../../archive/fileDialog';
import { RecordStepper } from '../../data/components/RecordStepper';
import { DataModal } from '../../data/components/DataModal';
import { useDataStore } from '../../data/store/dataStore';
import { printService } from '../../printing/printService';
import { usePrinterStore } from '../../printing/printerStore';
import { useOperatorStore } from '../../operator/store/operatorStore';
import { useHistoryStore } from '../../history/store/historyStore';
import { PrintPreviewModal } from '../../printing/PrintPreviewModal';

export const Toolbar: React.FC = () => {
  const store = useCanvasStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDataModalOpen, setIsDataModalOpen] = React.useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = React.useState(false);
  const [isPrinting, setIsPrinting] = React.useState(false);

  const handleOpenLblz = async () => {
    try {
      const result = await openTemplateFileDialog();
      if (result && result.template) {
        store.setTemplate(result.template);
      }
    } catch (err) {
      console.error('Failed to open .lblz archive:', err);
    }
  };

  const handleSaveLblz = async () => {
    try {
      let thumbBlob: Blob | null = null;
      const canvasEl = document.querySelector('canvas');
      if (canvasEl) {
        thumbBlob = await new Promise<Blob | null>((resolve) =>
          canvasEl.toBlob((b) => resolve(b), 'image/png')
        );
      }
      await saveTemplateFileDialog(store.template, thumbBlob, store.template.name || 'template');
    } catch (err) {
      console.error('Failed to save .lblz archive:', err);
    }
  };

  const handlePrimaryPrint = async () => {
    setIsPrinting(true);
    try {
      const dataStore = useDataStore.getState();
      const activeRow = dataStore.getActiveRecord();
      const printerStore = usePrinterStore.getState();
      const printer = printerStore.selectedPrinterName || 'Windows Default Queue';

      await printService.submitPrintJob({
        template: store.template,
        rows: activeRow ? [activeRow as Record<string, string>] : undefined,
        printerName: printer,
        copies: 1,
        description: `Designer Print - ${store.template.name || 'Untitled'}`,
      });
    } catch (err) {
      console.error('Print submission failed:', err);
    } finally {
      setIsPrinting(false);
    }
  };

  const handleAddText = () => {
    const textObj = createDefaultText(10, 10);
    store.addObject(textObj);
  };

  const handleAddTextBox = () => {
    const textBoxObj = createDefaultTextBox(store.template.widthMm, store.template.heightMm);
    store.addObject(textBoxObj);
  };

  const handleAddBarcode128 = () => {
    const barcodeObj: LabelObject = {
      id: crypto.randomUUID().replace(/-/g, ''),
      type: 'BarcodeCode128',
      name: 'Barcode 128',
      text: '12345678',
      bindingExpression: '',
      xMm: 10,
      yMm: 20,
      widthMm: 40,
      heightMm: 15,
      rotation: 0,
      zIndex: 0,
      isLocked: false,
      isVisible: true,
      barcodeSymbology: 'Code128',
      barcodeApplicationProfile: 'General',
      barcodeHriPlacement: 'Below',
      barcodeTextFontSizePt: 7,
      barcodeCheckDigitPolicy: 'None',
      barcodeHriShowCheckDigit: true,
      barcodeModuleWidthMm: 0,
      barcodeWidthMode: 'FrameOwned',
      qrSizingMode: 'AutoSizeByData',
      qrErrorCorrection: 'M',
      qrFixedVersion: 1,
      qrModuleSizePx: 6,
      qrQuietZoneModules: 2,
      qrDpi: 300,
      bearerBarStyle: 'None',
      bearerBarThicknessMm: 1.0,
      style: {
        fontFamily: 'Arial',
        fontSizePt: 7,
        lineHeightPt: 0,
        bold: false,
        italic: false,
        underline: false,
        alignment: 'Center',
        textDirection: 'Auto',
        textSizing: 'AutoFit',
        textOverflow: 'AllowOverflow',
        textFitMinimumFontSizePt: 4,
        textFitMaximumFontSizePt: 7,
        textFitMinimumScale: 0.5,
        textFitMaximumScale: 1.0,
        verticalAlignment: 'Center',
        textPaddingMm: 0,
        textPaddingLeftMm: 0,
        textPaddingRightMm: 0,
        textPaddingTopMm: 0,
        textPaddingBottomMm: 0,
        borderThicknessMm: 0,
        outlineStyle: 'None',
        fillStyle: 'Solid',
        cornerRadiusMm: 0,
        fillColor: '#FFFFFFFF',
        strokeColor: '#FF000000',
      },
    };
    store.addObject(barcodeObj);
  };

  const handleAddQRCode = () => {
    const qrObj: LabelObject = {
      id: crypto.randomUUID().replace(/-/g, ''),
      type: 'QRCode',
      name: 'QR Code',
      text: 'https://anlabel.dev',
      bindingExpression: '',
      xMm: 10,
      yMm: 10,
      widthMm: 20,
      heightMm: 20,
      rotation: 0,
      zIndex: 0,
      isLocked: false,
      isVisible: true,
      barcodeSymbology: 'QRCode',
      barcodeApplicationProfile: 'General',
      barcodeHriPlacement: 'None',
      barcodeTextFontSizePt: 7,
      barcodeCheckDigitPolicy: 'None',
      barcodeHriShowCheckDigit: false,
      barcodeModuleWidthMm: 0,
      barcodeWidthMode: 'FrameOwned',
      qrSizingMode: 'AutoSizeByData',
      qrErrorCorrection: 'M',
      qrFixedVersion: 1,
      qrModuleSizePx: 6,
      qrQuietZoneModules: 2,
      qrDpi: 300,
      bearerBarStyle: 'None',
      bearerBarThicknessMm: 1.0,
      style: {
        fontFamily: 'Arial',
        fontSizePt: 7,
        lineHeightPt: 0,
        bold: false,
        italic: false,
        underline: false,
        alignment: 'Center',
        textDirection: 'Auto',
        textSizing: 'AutoFit',
        textOverflow: 'AllowOverflow',
        textFitMinimumFontSizePt: 4,
        textFitMaximumFontSizePt: 7,
        textFitMinimumScale: 0.5,
        textFitMaximumScale: 1.0,
        verticalAlignment: 'Center',
        textPaddingMm: 0,
        textPaddingLeftMm: 0,
        textPaddingRightMm: 0,
        textPaddingTopMm: 0,
        textPaddingBottomMm: 0,
        borderThicknessMm: 0,
        outlineStyle: 'None',
        fillStyle: 'Solid',
        cornerRadiusMm: 0,
        fillColor: '#FFFFFFFF',
        strokeColor: '#FF000000',
      },
    };
    store.addObject(qrObj);
  };

  const handleAddRectangle = () => {
    const rectObj: LabelObject = {
      id: crypto.randomUUID().replace(/-/g, ''),
      type: 'Rectangle',
      name: 'Rectangle',
      text: '',
      bindingExpression: '',
      xMm: 15,
      yMm: 15,
      widthMm: 30,
      heightMm: 20,
      rotation: 0,
      zIndex: 0,
      isLocked: false,
      isVisible: true,
      barcodeSymbology: 'Code128',
      barcodeApplicationProfile: 'General',
      barcodeHriPlacement: 'None',
      barcodeTextFontSizePt: 7,
      barcodeCheckDigitPolicy: 'None',
      barcodeHriShowCheckDigit: false,
      barcodeModuleWidthMm: 0,
      barcodeWidthMode: 'FrameOwned',
      qrSizingMode: 'AutoSizeByData',
      qrErrorCorrection: 'M',
      qrFixedVersion: 1,
      qrModuleSizePx: 6,
      qrQuietZoneModules: 2,
      qrDpi: 300,
      bearerBarStyle: 'None',
      bearerBarThicknessMm: 1.0,
      style: {
        fontFamily: 'Arial',
        fontSizePt: 10,
        lineHeightPt: 0,
        bold: false,
        italic: false,
        underline: false,
        alignment: 'Left',
        textDirection: 'Auto',
        textSizing: 'AutoFit',
        textOverflow: 'AllowOverflow',
        textFitMinimumFontSizePt: 4,
        textFitMaximumFontSizePt: 10,
        textFitMinimumScale: 0.5,
        textFitMaximumScale: 1.0,
        verticalAlignment: 'Center',
        textPaddingMm: 0,
        textPaddingLeftMm: 0,
        textPaddingRightMm: 0,
        textPaddingTopMm: 0,
        textPaddingBottomMm: 0,
        borderThicknessMm: 0.5,
        outlineStyle: 'Solid',
        fillStyle: 'None',
        cornerRadiusMm: 0,
        fillColor: '#FFFFFFFF',
        strokeColor: '#FF1F2937',
      },
    };
    store.addObject(rectObj);
  };

  const handleAddEllipse = () => {
    const ellipseObj: LabelObject = {
      id: crypto.randomUUID().replace(/-/g, ''),
      type: 'Ellipse',
      name: 'Ellipse',
      text: '',
      bindingExpression: '',
      xMm: 20,
      yMm: 15,
      widthMm: 25,
      heightMm: 25,
      rotation: 0,
      zIndex: 0,
      isLocked: false,
      isVisible: true,
      barcodeSymbology: 'Code128',
      barcodeApplicationProfile: 'General',
      barcodeHriPlacement: 'None',
      barcodeTextFontSizePt: 7,
      barcodeCheckDigitPolicy: 'None',
      barcodeHriShowCheckDigit: false,
      barcodeModuleWidthMm: 0,
      barcodeWidthMode: 'FrameOwned',
      qrSizingMode: 'AutoSizeByData',
      qrErrorCorrection: 'M',
      qrFixedVersion: 1,
      qrModuleSizePx: 6,
      qrQuietZoneModules: 2,
      qrDpi: 300,
      bearerBarStyle: 'None',
      bearerBarThicknessMm: 1.0,
      style: {
        fontFamily: 'Arial',
        fontSizePt: 10,
        lineHeightPt: 0,
        bold: false,
        italic: false,
        underline: false,
        alignment: 'Left',
        textDirection: 'Auto',
        textSizing: 'AutoFit',
        textOverflow: 'AllowOverflow',
        textFitMinimumFontSizePt: 4,
        textFitMaximumFontSizePt: 10,
        textFitMinimumScale: 0.5,
        textFitMaximumScale: 1.0,
        verticalAlignment: 'Center',
        textPaddingMm: 0,
        textPaddingLeftMm: 0,
        textPaddingRightMm: 0,
        textPaddingTopMm: 0,
        textPaddingBottomMm: 0,
        borderThicknessMm: 0.5,
        outlineStyle: 'Solid',
        fillStyle: 'None',
        cornerRadiusMm: 0,
        fillColor: '#FFFFFFFF',
        strokeColor: '#FF1F2937',
      },
    };
    store.addObject(ellipseObj);
  };

  const handleAddLine = () => {
    const lineObj: LabelObject = {
      id: crypto.randomUUID().replace(/-/g, ''),
      type: 'Line',
      name: 'Line',
      text: '',
      bindingExpression: '',
      xMm: 10,
      yMm: 25,
      widthMm: 35,
      heightMm: 0,
      rotation: 0,
      zIndex: 0,
      isLocked: false,
      isVisible: true,
      barcodeSymbology: 'Code128',
      barcodeApplicationProfile: 'General',
      barcodeHriPlacement: 'None',
      barcodeTextFontSizePt: 7,
      barcodeCheckDigitPolicy: 'None',
      barcodeHriShowCheckDigit: false,
      barcodeModuleWidthMm: 0,
      barcodeWidthMode: 'FrameOwned',
      qrSizingMode: 'AutoSizeByData',
      qrErrorCorrection: 'M',
      qrFixedVersion: 1,
      qrModuleSizePx: 6,
      qrQuietZoneModules: 2,
      qrDpi: 300,
      bearerBarStyle: 'None',
      bearerBarThicknessMm: 1.0,
      style: {
        fontFamily: 'Arial',
        fontSizePt: 10,
        lineHeightPt: 0,
        bold: false,
        italic: false,
        underline: false,
        alignment: 'Left',
        textDirection: 'Auto',
        textSizing: 'AutoFit',
        textOverflow: 'AllowOverflow',
        textFitMinimumFontSizePt: 4,
        textFitMaximumFontSizePt: 10,
        textFitMinimumScale: 0.5,
        textFitMaximumScale: 1.0,
        verticalAlignment: 'Center',
        textPaddingMm: 0,
        textPaddingLeftMm: 0,
        textPaddingRightMm: 0,
        textPaddingTopMm: 0,
        textPaddingBottomMm: 0,
        borderThicknessMm: 0.5,
        outlineStyle: 'Solid',
        fillStyle: 'None',
        cornerRadiusMm: 0,
        fillColor: '#FFFFFFFF',
        strokeColor: '#FF1F2937',
      },
    };
    store.addObject(lineObj);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      const imgObj: LabelObject = {
        id: crypto.randomUUID().replace(/-/g, ''),
        type: 'Image',
        name: file.name.replace(/\.[^/.]+$/, ''),
        text: '',
        bindingExpression: '',
        imageDataBase64: base64,
        xMm: 10,
        yMm: 10,
        widthMm: 25,
        heightMm: 25,
        rotation: 0,
        zIndex: 0,
        isLocked: false,
        isVisible: true,
        barcodeSymbology: 'Code128',
        barcodeApplicationProfile: 'General',
        barcodeHriPlacement: 'None',
        barcodeTextFontSizePt: 7,
        barcodeCheckDigitPolicy: 'None',
        barcodeHriShowCheckDigit: false,
        barcodeModuleWidthMm: 0,
        barcodeWidthMode: 'FrameOwned',
        qrSizingMode: 'AutoSizeByData',
        qrErrorCorrection: 'M',
        qrFixedVersion: 1,
        qrModuleSizePx: 6,
        qrQuietZoneModules: 2,
        qrDpi: 300,
        bearerBarStyle: 'None',
        bearerBarThicknessMm: 1.0,
        style: {
          fontFamily: 'Arial',
          fontSizePt: 10,
          lineHeightPt: 0,
          bold: false,
          italic: false,
          underline: false,
          alignment: 'Left',
          textDirection: 'Auto',
          textSizing: 'AutoFit',
          textOverflow: 'AllowOverflow',
          textFitMinimumFontSizePt: 4,
          textFitMaximumFontSizePt: 10,
          textFitMinimumScale: 0.5,
          textFitMaximumScale: 1.0,
          verticalAlignment: 'Center',
          textPaddingMm: 0,
          textPaddingLeftMm: 0,
          textPaddingRightMm: 0,
          textPaddingTopMm: 0,
          textPaddingBottomMm: 0,
          borderThicknessMm: 0,
          outlineStyle: 'None',
          fillStyle: 'None',
          cornerRadiusMm: 0,
          fillColor: '#FFFFFFFF',
          strokeColor: '#FF1F2937',
        },
      };
      store.addObject(imgObj);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const hasSelection = store.selectedIds.length > 0;
  const multiSelection = store.selectedIds.length > 1;

  return (
    <>
      <div className="h-10 bg-white border-b border-slate-200 px-3 flex items-center justify-between text-xs text-slate-700 select-none shadow-sm">
        {/* File Archive & Media Setup Tools */}
        <div className="flex items-center space-x-1 border-r border-slate-200 pr-3">
          <button
            onClick={handleOpenLblz}
            className="p-1.5 hover:bg-slate-100 rounded text-slate-700 transition flex items-center space-x-1"
            title="Open .lblz Archive or .anlabel template"
          >
            <FolderOpen className="w-3.5 h-3.5 text-blue-600" />
            <span className="hidden md:inline font-medium">Open .lblz</span>
          </button>

          <button
            onClick={handleSaveLblz}
            className="p-1.5 hover:bg-slate-100 rounded text-slate-700 transition flex items-center space-x-1"
            title="Save Self-Contained .lblz ZIP Archive"
          >
            <Save className="w-3.5 h-3.5 text-emerald-600" />
            <span className="hidden md:inline font-medium">Save .lblz</span>
          </button>

          <div className="h-4 w-px bg-slate-200 mx-1" />

          {/* Primary Label Roll & Paper Setup */}
          <div className="flex items-center space-x-1">
            <button
              onClick={() => store.setRollDialogOpen(true)}
              className="p-1.5 rounded transition flex items-center space-x-1.5 bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 shadow-xs"
              title="Configure Label Paper Dimensions & Roll Settings (Zebra, TSC, Sato, Honeywell)"
            >
              <Sliders className="w-3.5 h-3.5 text-blue-600" />
              <span className="font-semibold text-xs whitespace-nowrap">
                {store.template.widthMm} × {store.template.heightMm} mm (Roll)
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                store.updateRollDimensions(store.template.heightMm, store.template.widthMm);
              }}
              className="p-1.5 rounded transition bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-600"
              title={`Flip Orientation (${store.template.widthMm > store.template.heightMm ? 'Landscape → Portrait' : 'Portrait → Landscape'})`}
            >
              <RotateCw className="w-3.5 h-3.5 text-slate-500" />
            </button>
          </div>

          {/* Milestone 4: Data Manager & Record Stepper */}
          <div className="h-4 w-px bg-slate-200 mx-1" />

          <button
            onClick={() => setIsDataModalOpen(true)}
            className="p-1.5 hover:bg-slate-100 rounded text-slate-700 transition flex items-center space-x-1"
            title="Open Data Ingestion & Spreadsheet Grid"
          >
            <Database className="w-3.5 h-3.5 text-blue-600" />
            <span className="hidden md:inline font-medium">Data</span>
          </button>

          <RecordStepper />

          {/* Milestone 5: Print Execution, Operator Kiosk & Audit History */}
          <div className="h-4 w-px bg-slate-200 mx-1" />

          <button
            onClick={handlePrimaryPrint}
            disabled={isPrinting}
            className="p-1.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded font-medium flex items-center space-x-1 shadow-sm transition disabled:opacity-50"
            title="Print Current Label"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline font-semibold">{isPrinting ? 'Printing...' : 'Print'}</span>
          </button>

          <button
            onClick={() => useOperatorStore.getState().setKioskMode(true)}
            className="p-1.5 hover:bg-slate-100 rounded text-slate-700 transition flex items-center space-x-1"
            title="Switch to Operator Station Kiosk"
          >
            <Monitor className="w-3.5 h-3.5 text-blue-600" />
            <span className="hidden xl:inline font-medium">Kiosk</span>
          </button>

          <button
            onClick={() => useHistoryStore.getState().setDrawerOpen(true)}
            className="p-1.5 hover:bg-slate-100 rounded text-slate-700 transition flex items-center space-x-1"
            title="View Print Audit History & 1-Click Re-print"
          >
            <History className="w-3.5 h-3.5 text-indigo-600" />
            <span className="hidden xl:inline font-medium">History</span>
          </button>
        </div>

        {/* Element Insertion Tools */}
      <div className="flex items-center space-x-1 border-r border-slate-200 pr-3">
        <button
          onClick={handleAddText}
          className="p-1.5 hover:bg-slate-100 rounded text-slate-700 transition flex items-center space-x-1"
          title="Add Free Text (Content-owned)"
        >
          <Type className="w-3.5 h-3.5 text-blue-600" />
          <span className="hidden sm:inline">Text</span>
        </button>

        <button
          onClick={handleAddTextBox}
          className="p-1.5 hover:bg-slate-100 rounded text-slate-700 transition flex items-center space-x-1"
          title="Add Bounded TextBox (Frame-owned, wrapped & clipped)"
        >
          <SquareDashedBottomCode className="w-3.5 h-3.5 text-indigo-600" />
          <span className="hidden sm:inline">TextBox</span>
        </button>

        <button
          onClick={handleAddBarcode128}
          className="p-1.5 hover:bg-slate-100 rounded text-slate-700 transition flex items-center space-x-1"
          title="Add Barcode (Code 128 / EAN)"
        >
          <Barcode className="w-3.5 h-3.5 text-emerald-600" />
          <span className="hidden sm:inline">1D Barcode</span>
        </button>

        <button
          onClick={handleAddQRCode}
          className="p-1.5 hover:bg-slate-100 rounded text-slate-700 transition flex items-center space-x-1"
          title="Add 2D Matrix (QR / Data Matrix)"
        >
          <QrCode className="w-3.5 h-3.5 text-teal-600" />
          <span className="hidden sm:inline">QR Code</span>
        </button>

        <button
          onClick={handleAddRectangle}
          className="p-1.5 hover:bg-slate-100 rounded text-slate-700 transition"
          title="Add Rectangle"
        >
          <Square className="w-3.5 h-3.5 text-amber-600" />
        </button>

        <button
          onClick={handleAddEllipse}
          className="p-1.5 hover:bg-slate-100 rounded text-slate-700 transition"
          title="Add Ellipse"
        >
          <Circle className="w-3.5 h-3.5 text-amber-600" />
        </button>

        <button
          onClick={handleAddLine}
          className="p-1.5 hover:bg-slate-100 rounded text-slate-700 transition"
          title="Add Line"
        >
          <Slash className="w-3.5 h-3.5 text-amber-600" />
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          className="p-1.5 hover:bg-slate-100 rounded text-slate-700 transition"
          title="Insert Image"
        >
          <ImageIcon className="w-3.5 h-3.5 text-purple-600" />
        </button>
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleImageUpload}
          accept="image/*"
          className="hidden"
        />
      </div>

      {/* Alignment & Distribution */}
      <div className="flex items-center space-x-1 border-r border-slate-200 px-3">
        <button
          onClick={() => store.alignSelected('Left')}
          disabled={!multiSelection}
          className="p-1.5 hover:bg-slate-100 disabled:opacity-30 rounded text-slate-700 transition"
          title="Align Left"
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => store.alignSelected('HorizontalCenter')}
          disabled={!multiSelection}
          className="p-1.5 hover:bg-slate-100 disabled:opacity-30 rounded text-slate-700 transition"
          title="Align Horizontal Center"
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => store.alignSelected('Right')}
          disabled={!multiSelection}
          className="p-1.5 hover:bg-slate-100 disabled:opacity-30 rounded text-slate-700 transition"
          title="Align Right"
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => store.alignSelected('Top')}
          disabled={!multiSelection}
          className="p-1.5 hover:bg-slate-100 disabled:opacity-30 rounded text-slate-700 transition"
          title="Align Top"
        >
          <AlignStartVertical className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => store.alignSelected('VerticalCenter')}
          disabled={!multiSelection}
          className="p-1.5 hover:bg-slate-100 disabled:opacity-30 rounded text-slate-700 transition"
          title="Align Vertical Center"
        >
          <AlignCenterVertical className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => store.alignSelected('Bottom')}
          disabled={!multiSelection}
          className="p-1.5 hover:bg-slate-100 disabled:opacity-30 rounded text-slate-700 transition"
          title="Align Bottom"
        >
          <AlignEndVertical className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Selection Operations (Duplicate / Delete) */}
      <div className="flex items-center space-x-1 border-r border-slate-200 px-3">
        <button
          onClick={() => store.duplicateSelectedObjects()}
          disabled={!hasSelection}
          className="p-1.5 hover:bg-slate-100 disabled:opacity-30 rounded text-slate-700 transition"
          title="Duplicate Selected"
        >
          <Copy className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => store.removeSelectedObjects()}
          disabled={!hasSelection}
          className="p-1.5 hover:bg-red-50 disabled:opacity-30 rounded text-red-600 transition"
          title="Delete Selected"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Undo / Redo */}
      <div className="flex items-center space-x-1 border-r border-slate-200 px-3">
        <button
          onClick={() => store.undo()}
          disabled={!store.canUndo()}
          className="p-1.5 hover:bg-slate-100 disabled:opacity-30 rounded text-slate-700 transition"
          title="Undo (Ctrl+Z)"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => store.redo()}
          disabled={!store.canRedo()}
          className="p-1.5 hover:bg-slate-100 disabled:opacity-30 rounded text-slate-700 transition"
          title="Redo (Ctrl+Y)"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Grid & Zoom Controls */}
      <div className="flex items-center space-x-2 pl-3">
        <button
          onClick={() => store.setSnapToGrid(!store.snapToGrid)}
          className={`p-1.5 rounded transition flex items-center space-x-1 ${
            store.snapToGrid ? 'bg-blue-100 text-blue-700' : 'hover:bg-slate-100 text-slate-600'
          }`}
          title="Toggle Snap to Grid"
        >
          <Grid className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => store.zoomOut()}
          className="p-1.5 hover:bg-slate-100 rounded text-slate-600 transition"
          title="Zoom Out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span
          className="font-mono text-[11px] text-slate-600 cursor-pointer w-12 text-center"
          onClick={() => store.resetZoom()}
          title="Reset to 100%"
        >
          {Math.round(store.viewport.zoom * 100)}%
        </span>
        <button
          onClick={() => store.zoomIn()}
          className="p-1.5 hover:bg-slate-100 rounded text-slate-600 transition"
          title="Zoom In"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => {
            // Container width & height estimate
            store.zoomToFit(800, 600);
          }}
          className="p-1.5 hover:bg-slate-100 rounded text-slate-600 transition"
          title="Zoom to Fit"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setIsPreviewModalOpen(true)}
          className="p-1.5 hover:bg-slate-100 rounded text-blue-600 transition"
          title="300 DPI C# Print Preview"
        >
          <Eye className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>

    {/* Media Dialogs */}
    <ErrorBoundary componentName="Sheet Media Setup Dialog" onReset={() => store.setSheetDialogOpen(false)}>
      {store.isSheetDialogOpen && (
        <SheetMediaDialog
          isOpen={store.isSheetDialogOpen}
          onClose={() => store.setSheetDialogOpen(false)}
          currentConfig={store.sheetConfig}
          currentStartCellIndex={store.startCellIndex}
          onApplyConfig={(cfg, cellIdx) => store.setSheetConfig(cfg, cellIdx)}
          dpi={store.template.dpi}
          onSwitchToRoll={() => {
            store.setSheetDialogOpen(false);
            store.setRollDialogOpen(true);
          }}
        />
      )}
    </ErrorBoundary>

    <ErrorBoundary componentName="Roll Media Setup Dialog" onReset={() => store.setRollDialogOpen(false)}>
      {store.isRollDialogOpen && (
        <RollMediaDialog
          isOpen={store.isRollDialogOpen}
          onClose={() => store.setRollDialogOpen(false)}
          initialConfig={store.rollConfig}
          onApply={(cfg) => store.setRollConfig(cfg)}
        />
      )}
    </ErrorBoundary>

    <DataModal
      isOpen={isDataModalOpen}
      onClose={() => setIsDataModalOpen(false)}
    />

    <PrintPreviewModal
      isOpen={isPreviewModalOpen}
      onClose={() => setIsPreviewModalOpen(false)}
      template={store.template}
      activeRow={useDataStore.getState().getActiveRecord()}
      printerName={usePrinterStore.getState().selectedPrinterName || ''}
    />
  </>
  );
};
