import {
  Component,
  OnInit,
  OnDestroy,
  signal,
  ViewChild,
  ElementRef,
  AfterViewInit,
  computed,
  effect
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MapService, MapShape, MapData, Point } from '../../services/map.service';

type DrawMode = 'none' | 'rectangle' | 'polygon';

@Component({
  selector: 'app-map-editor',
  imports: [FormsModule],
  templateUrl: './map-editor.html',
  styleUrl: './map-editor.scss'
})
export class MapEditor implements OnInit, OnDestroy, AfterViewInit {
  @ViewChild('mapCanvas') canvasRef!: ElementRef<HTMLCanvasElement>;

  drawMode = signal<DrawMode>('none');
  shapes = signal<MapShape[]>([]);
  imageUrl = signal<string | null>(null);
  imageWidth = signal(0);
  imageHeight = signal(0);
  selectedShapeId = signal<string | null>(null);
  shapeLabel = signal('');
  shapeColor = signal('#3b82f6');
  saving = signal(false);
  error = signal('');

  // Rectangle drawing state
  private rectStart: Point | null = null;
  private rectCurrent: Point | null = null;
  private isDragging = false;

  // Polygon drawing state
  private polygonPoints: Point[] = [];

  private mapImage: HTMLImageElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private canvasScale = 1;

  readonly isDrawing = computed(() => this.drawMode() !== 'none');

  constructor(readonly mapService: MapService) {
    effect(() => {
      const data = this.mapService.mapData();
      if (data) {
        this.imageUrl.set(data.imageUrl);
        this.imageWidth.set(data.imageWidth);
        this.imageHeight.set(data.imageHeight);
        this.shapes.set([...data.shapes]);
        this.loadImage(data.imageUrl);
      }
    });
  }

  ngOnInit(): void {
    this.mapService.listenToMap();
  }

  ngOnDestroy(): void {
    this.mapService.stopListening();
  }

  ngAfterViewInit(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (canvas) {
      this.ctx = canvas.getContext('2d');
    }
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.error.set('');
    try {
      const url = await this.mapService.uploadMapImage(file);
      this.imageUrl.set(url);
      this.shapes.set([]);
      this.loadImage(url);
    } catch (e: any) {
      this.error.set(e.message ?? 'Failed to upload image');
    }
  }

  private loadImage(url: string): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      this.mapImage = img;
      this.imageWidth.set(img.naturalWidth);
      this.imageHeight.set(img.naturalHeight);
      this.resizeCanvas();
      this.redraw();
    };
    img.src = url;
  }

  private resizeCanvas(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas || !this.mapImage) return;

    const container = canvas.parentElement;
    if (!container) return;

    const maxWidth = container.clientWidth;
    const ratio = this.mapImage.naturalWidth / this.mapImage.naturalHeight;

    const displayWidth = Math.min(maxWidth, this.mapImage.naturalWidth);
    const displayHeight = displayWidth / ratio;

    this.canvasScale = this.mapImage.naturalWidth / displayWidth;

    canvas.width = displayWidth;
    canvas.height = displayHeight;
    canvas.style.width = displayWidth + 'px';
    canvas.style.height = displayHeight + 'px';
  }

  setMode(mode: DrawMode): void {
    if (this.drawMode() === mode) {
      this.drawMode.set('none');
    } else {
      this.drawMode.set(mode);
    }
    this.rectStart = null;
    this.rectCurrent = null;
    this.isDragging = false;
    this.polygonPoints = [];
    this.redraw();
  }

  onCanvasMouseDown(event: MouseEvent): void {
    const point = this.getCanvasPoint(event);

    if (this.drawMode() === 'rectangle') {
      this.rectStart = point;
      this.isDragging = true;
    } else if (this.drawMode() === 'polygon') {
      if (this.polygonPoints.length > 2 && this.isNearFirstPoint(point)) {
        this.finishPolygon();
      } else {
        this.polygonPoints.push(point);
        this.redraw();
        this.drawPolygonPreview();
      }
    } else {
      // Selection mode: find clicked shape
      this.selectShapeAt(point);
    }
  }

  onCanvasMouseMove(event: MouseEvent): void {
    if (this.drawMode() === 'rectangle' && this.isDragging && this.rectStart) {
      this.rectCurrent = this.getCanvasPoint(event);
      this.redraw();
      this.drawRectPreview();
    } else if (this.drawMode() === 'polygon' && this.polygonPoints.length > 0) {
      this.redraw();
      this.drawPolygonPreview();
      // Draw line from last point to mouse
      const point = this.getCanvasPoint(event);
      if (this.ctx) {
        this.ctx.beginPath();
        const last = this.polygonPoints[this.polygonPoints.length - 1];
        this.ctx.moveTo(last.x / this.canvasScale, last.y / this.canvasScale);
        this.ctx.lineTo(point.x / this.canvasScale, point.y / this.canvasScale);
        this.ctx.strokeStyle = this.shapeColor();
        this.ctx.lineWidth = 2;
        this.ctx.setLineDash([5, 5]);
        this.ctx.stroke();
        this.ctx.setLineDash([]);
      }
    }
  }

  onCanvasMouseUp(event: MouseEvent): void {
    if (this.drawMode() === 'rectangle' && this.isDragging && this.rectStart) {
      const end = this.getCanvasPoint(event);
      const width = Math.abs(end.x - this.rectStart.x);
      const height = Math.abs(end.y - this.rectStart.y);

      if (width > 5 && height > 5) {
        const topLeft: Point = {
          x: Math.min(this.rectStart.x, end.x),
          y: Math.min(this.rectStart.y, end.y)
        };
        const bottomRight: Point = {
          x: Math.max(this.rectStart.x, end.x),
          y: Math.max(this.rectStart.y, end.y)
        };

        const shape: MapShape = {
          id: this.generateId(),
          type: 'rectangle',
          points: [
            topLeft,
            { x: bottomRight.x, y: topLeft.y },
            bottomRight,
            { x: topLeft.x, y: bottomRight.y }
          ],
          label: this.shapeLabel() || 'Section ' + (this.shapes().length + 1),
          color: this.shapeColor()
        };

        this.shapes.update(s => [...s, shape]);
      }

      this.rectStart = null;
      this.rectCurrent = null;
      this.isDragging = false;
      this.shapeLabel.set('');
      this.redraw();
    }
  }

  private finishPolygon(): void {
    if (this.polygonPoints.length < 3) return;

    const shape: MapShape = {
      id: this.generateId(),
      type: 'polygon',
      points: [...this.polygonPoints],
      label: this.shapeLabel() || 'Section ' + (this.shapes().length + 1),
      color: this.shapeColor()
    };

    this.shapes.update(s => [...s, shape]);
    this.polygonPoints = [];
    this.shapeLabel.set('');
    this.redraw();
  }

  deleteSelectedShape(): void {
    const id = this.selectedShapeId();
    if (!id) return;
    this.shapes.update(s => s.filter(shape => shape.id !== id));
    this.selectedShapeId.set(null);
    this.redraw();
  }

  async saveShapes(): Promise<void> {
    if (!this.imageUrl()) return;

    this.saving.set(true);
    this.error.set('');
    try {
      const data: MapData = {
        imageUrl: this.imageUrl()!,
        shapes: this.shapes(),
        imageWidth: this.imageWidth(),
        imageHeight: this.imageHeight()
      };
      await this.mapService.saveMap(data);
    } catch (e: any) {
      this.error.set(e.message ?? 'Failed to save map');
    } finally {
      this.saving.set(false);
    }
  }

  private getCanvasPoint(event: MouseEvent): Point {
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * this.canvasScale,
      y: (event.clientY - rect.top) * this.canvasScale
    };
  }

  private isNearFirstPoint(point: Point): boolean {
    if (this.polygonPoints.length === 0) return false;
    const first = this.polygonPoints[0];
    const dist = Math.sqrt(
      Math.pow(point.x - first.x, 2) + Math.pow(point.y - first.y, 2)
    );
    return dist < 15 * this.canvasScale;
  }

  private selectShapeAt(point: Point): void {
    // Check shapes in reverse order (topmost first)
    for (let i = this.shapes().length - 1; i >= 0; i--) {
      const shape = this.shapes()[i];
      if (this.isPointInShape(point, shape)) {
        this.selectedShapeId.set(shape.id);
        this.redraw();
        return;
      }
    }
    this.selectedShapeId.set(null);
    this.redraw();
  }

  private isPointInShape(point: Point, shape: MapShape): boolean {
    const pts = shape.points;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, yi = pts[i].y;
      const xj = pts[j].x, yj = pts[j].y;
      const intersect =
        yi > point.y !== yj > point.y &&
        point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  private redraw(): void {
    if (!this.ctx || !this.canvasRef) return;
    const canvas = this.canvasRef.nativeElement;
    this.ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (this.mapImage) {
      this.ctx.drawImage(this.mapImage, 0, 0, canvas.width, canvas.height);
    }

    for (const shape of this.shapes()) {
      this.drawShape(shape, shape.id === this.selectedShapeId());
    }
  }

  private drawShape(shape: MapShape, selected: boolean): void {
    if (!this.ctx || shape.points.length < 2) return;

    const scale = 1 / this.canvasScale;
    this.ctx.beginPath();
    this.ctx.moveTo(shape.points[0].x * scale, shape.points[0].y * scale);
    for (let i = 1; i < shape.points.length; i++) {
      this.ctx.lineTo(shape.points[i].x * scale, shape.points[i].y * scale);
    }
    this.ctx.closePath();

    this.ctx.fillStyle = shape.color + '33';
    this.ctx.fill();

    this.ctx.strokeStyle = selected ? '#ff0000' : shape.color;
    this.ctx.lineWidth = selected ? 3 : 2;
    this.ctx.stroke();

    // Draw label
    if (shape.label) {
      const center = this.getShapeCenter(shape);
      this.ctx.font = 'bold 14px sans-serif';
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';

      const text = shape.label;
      const metrics = this.ctx.measureText(text);
      const padding = 4;

      this.ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      this.ctx.fillRect(
        center.x * scale - metrics.width / 2 - padding,
        center.y * scale - 8 - padding,
        metrics.width + padding * 2,
        16 + padding * 2
      );

      this.ctx.fillStyle = '#333';
      this.ctx.fillText(text, center.x * scale, center.y * scale);
    }
  }

  private getShapeCenter(shape: MapShape): Point {
    const sumX = shape.points.reduce((s, p) => s + p.x, 0);
    const sumY = shape.points.reduce((s, p) => s + p.y, 0);
    return {
      x: sumX / shape.points.length,
      y: sumY / shape.points.length
    };
  }

  private drawRectPreview(): void {
    if (!this.ctx || !this.rectStart || !this.rectCurrent) return;
    const scale = 1 / this.canvasScale;

    this.ctx.beginPath();
    this.ctx.rect(
      this.rectStart.x * scale,
      this.rectStart.y * scale,
      (this.rectCurrent.x - this.rectStart.x) * scale,
      (this.rectCurrent.y - this.rectStart.y) * scale
    );
    this.ctx.fillStyle = this.shapeColor() + '33';
    this.ctx.fill();
    this.ctx.strokeStyle = this.shapeColor();
    this.ctx.lineWidth = 2;
    this.ctx.setLineDash([5, 5]);
    this.ctx.stroke();
    this.ctx.setLineDash([]);
  }

  private drawPolygonPreview(): void {
    if (!this.ctx || this.polygonPoints.length === 0) return;
    const scale = 1 / this.canvasScale;

    // Draw completed lines
    this.ctx.beginPath();
    this.ctx.moveTo(this.polygonPoints[0].x * scale, this.polygonPoints[0].y * scale);
    for (let i = 1; i < this.polygonPoints.length; i++) {
      this.ctx.lineTo(this.polygonPoints[i].x * scale, this.polygonPoints[i].y * scale);
    }
    this.ctx.strokeStyle = this.shapeColor();
    this.ctx.lineWidth = 2;
    this.ctx.stroke();

    // Draw points
    for (const pt of this.polygonPoints) {
      this.ctx.beginPath();
      this.ctx.arc(pt.x * scale, pt.y * scale, 5, 0, Math.PI * 2);
      this.ctx.fillStyle = this.shapeColor();
      this.ctx.fill();
    }

    // Highlight first point as close target
    if (this.polygonPoints.length > 2) {
      this.ctx.beginPath();
      this.ctx.arc(
        this.polygonPoints[0].x * scale,
        this.polygonPoints[0].y * scale,
        10,
        0,
        Math.PI * 2
      );
      this.ctx.strokeStyle = this.shapeColor();
      this.ctx.lineWidth = 2;
      this.ctx.setLineDash([3, 3]);
      this.ctx.stroke();
      this.ctx.setLineDash([]);
    }
  }

  private generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
  }
}
