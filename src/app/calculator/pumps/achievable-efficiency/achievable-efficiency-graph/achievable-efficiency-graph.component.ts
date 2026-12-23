import { Component, OnInit, Input, SimpleChanges, ViewChild, ElementRef, HostListener, ChangeDetectorRef } from '@angular/core';
import { PsatService } from '../../../../psat/psat.service';
import { Settings } from '../../../../shared/models/settings';
import * as _ from 'lodash';
import { graphColors } from '../../../../shared/graphColors';
import { FormGroup } from '../../../../../../node_modules/@angular/forms';
import { SimpleChart, TraceData, TraceCoordinates } from '../../../../shared/models/plotting';
import { AchievableEfficiencyService, EfficiencyPoint, EfficiencyTrace } from '../achievable-efficiency.service';
import { PlotlyService } from 'angular-plotly.js';
import { defaultPlotlyConfig } from '../../../../shared/helperFunctions';
@Component({
    selector: 'app-achievable-efficiency-graph',
    templateUrl: './achievable-efficiency-graph.component.html',
    styleUrls: ['./achievable-efficiency-graph.component.css'],
    standalone: false
})
export class AchievableEfficiencyGraphComponent implements OnInit {
  @Input()
  efficiencyForm: FormGroup;
  @Input()
  toggleCalculate: boolean;
  @Input()
  toggleResetData: boolean;
  @Input()
  toggleExampleData: boolean;
  @Input()
  settings: Settings;

  @ViewChild("expandedChartDiv", { static: false }) expandedChartDiv: ElementRef;
  @ViewChild("panelChartDiv", { static: false }) panelChartDiv: ElementRef;
  @ViewChild('dataSummaryTable', { static: false }) dataSummaryTable: ElementRef;
  dataSummaryTableString: any;


  @HostListener('document:keyup', ['$event'])
  closeExpandedGraph(event) {
    if (this.expanded) {
      if (event.code === 'Escape') {
        this.contractChart();
      }
    }
  }

  // Tooltips
  hoverBtnGridLines: boolean = false;
  displayGridLinesTooltip: boolean = false;
  hoverBtnExpand: boolean = false;
  displayExpandTooltip: boolean = false;
  hoverBtnCollapse: boolean = false;
  displayCollapseTooltip: boolean = false;
  expanded: boolean = false;

  validEfficiency: boolean = false;
  firstChange: boolean = true;

  // Graphing / Defaults
  selectedDataPoints: Array<EfficiencyPoint>;
  pointColors: Array<string>;
  efficiencyChart: SimpleChart;
  xAxisTitle: string;
  defaultTraceCount: number = 2;
  defaultTraceOutlineColor = 'rgba(0, 0, 0, .6)';
  dataPointTraces: Array<EfficiencyTrace>;

  constructor(private psatService: PsatService,
    private achievableEfficiencyService: AchievableEfficiencyService,
    private cd: ChangeDetectorRef,
    private plotlyService: PlotlyService) { }

  ngOnInit() {
    this.xAxisTitle = `Flow Rate (${this.settings.flowMeasurement})`;
  }

  ngAfterViewInit() {
    this.renderChart();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (!this.firstChange) {
      if (this.efficiencyForm) {
        if (changes.toggleResetData) { this.achievableEfficiencyService.initChartData(); }
        this.renderChart();
      }
    } else {
      this.firstChange = false;
    }
  }

  get rangeGuidance(): string { return this.psatService.pumpEfficiencyRangeMessage(this.efficiencyForm.controls.pumpType.value, this.settings); }

  get hasLegacyPoints(): boolean { return this.selectedDataPoints?.some(point => point.calculationMethod === 'legacy') ?? false; }

  save() {
    this.achievableEfficiencyService.efficiencyChart.next(this.efficiencyChart);
    this.achievableEfficiencyService.selectedDataPoints.next(this.selectedDataPoints);
    this.achievableEfficiencyService.dataPointTraces.next(this.dataPointTraces);
  }

  renderChart() {
    this.pointColors = graphColors;
    this.efficiencyChart = this.achievableEfficiencyService.efficiencyChart.getValue();
    this.dataPointTraces = this.achievableEfficiencyService.dataPointTraces.getValue();
    this.selectedDataPoints = this.achievableEfficiencyService.selectedDataPoints.getValue();
    this.selectedDataPoints.forEach(point => { point.calculationMethod ??= 'legacy'; });
    this.setMaxAvgLines();
    this.setMaxAndAvgPoints();
    this.newPlot();
    this.save();
  }

  newPlot() {
    let traceData: Array<TraceData> = new Array();
    this.efficiencyChart.data.forEach((trace, i) => {
      traceData.push(trace);
    });
    this.dataPointTraces.forEach(trace => {
      traceData.push(trace);
    });

    let chartLayout = JSON.parse(JSON.stringify(this.efficiencyChart.layout));
    if (this.expanded && this.expandedChartDiv) {
      this.plotlyService.newPlot(this.expandedChartDiv.nativeElement, traceData, chartLayout, defaultPlotlyConfig(this.efficiencyChart.config, traceData))
        .then(chart => {
          chart.on('plotly_click', (graphData) => {
            this.createDataPoints(graphData);
          });
        });
    } else if (!this.expanded && this.panelChartDiv) {
      this.plotlyService.newPlot(this.panelChartDiv.nativeElement, traceData, chartLayout, defaultPlotlyConfig(this.efficiencyChart.config, traceData))
        .then(chart => {
          chart.on('plotly_click', (graphData) => {
            this.createDataPoints(graphData);
          });
        });
    }
  }

  updateChart() {
    this.setMaxAndAvgPoints();
    this.newPlot();
    this.save();
  }

  setMaxAvgLines() {
    // Default line traces
    let maxData: TraceCoordinates = this.getMaxData();
    this.efficiencyChart.data[0].x = maxData.x;
    this.efficiencyChart.data[0].y = maxData.y;
    this.efficiencyChart.data[0].line.color = this.getPointColor(0);

    let avgData: TraceCoordinates = this.getAvgData();
    this.efficiencyChart.data[1].x = avgData.x;
    this.efficiencyChart.data[1].y = avgData.y;
    this.efficiencyChart.data[1].line.color = this.getPointColor(1);

    this.efficiencyChart.layout.xaxis.title.text = this.xAxisTitle;
  }

  setMaxAndAvgPoints() {
    let currentPoints: EfficiencyPoint[] = this.getCurrentPoints(false);
    let isInvalidPlot: boolean = currentPoints.some(point =>isNaN(point.x) || isNaN(point.y) ||!isFinite(point.x) || !isFinite(point.y));
    let isDefinedPlot: boolean = currentPoints.length >= 2;

    if (!isInvalidPlot && isDefinedPlot) {
      this.validEfficiency = true;
      let maximumPoint: EfficiencyPoint = {
        calculationMethod: 'hi-2020-pchip',
      id: undefined,
        pointColor: this.getPointColor(0),
        x: currentPoints[0].x,
        y: currentPoints[0].y,
        name: 'Maximum',
        avgMaxEffColumn: this.getAvgMaxEffColumn(currentPoints[1].y, currentPoints[0].y)
      }

      if (this.selectedDataPoints.length === 0 || this.selectedDataPoints[0].id !== undefined) {
        this.selectedDataPoints.unshift(maximumPoint);
      } else {
        this.selectedDataPoints.shift();
        this.selectedDataPoints.unshift(maximumPoint);
      }
  
      let maximumPointTrace = this.achievableEfficiencyService.getTraceDataFromPoint(maximumPoint);
      let hoverTemplate = 'Flow Rate' + ': %{x} <br>' + 'Maximum' + ': %{y:.2r}% <br>' + '<extra></extra>';
      maximumPointTrace.hovertemplate = hoverTemplate;
      maximumPointTrace.marker.line = {
        color: this.defaultTraceOutlineColor,
        width: 4
      }
      this.efficiencyChart.data[this.defaultTraceCount] = maximumPointTrace;

  
      let averagePoint: EfficiencyPoint = {
        calculationMethod: 'hi-2020-pchip',
      id: undefined,
        pointColor: this.getPointColor(1),
        x: currentPoints[1].x,
        y: currentPoints[1].y,
        name: 'Average'
      }
      let averagePointTrace = this.achievableEfficiencyService.getTraceDataFromPoint(averagePoint);
      hoverTemplate = 'Flow Rate' + ': %{x} <br>' + 'Average' + ': %{y:.2r}% <br>' + '<extra></extra>';
      averagePointTrace.hovertemplate = hoverTemplate;
      averagePointTrace.marker.line = {
        color: this.defaultTraceOutlineColor,
        width: 4
      }
      this.efficiencyChart.data[this.defaultTraceCount + 1] = averagePointTrace;
      this.cd.detectChanges();

    } else {
      this.validEfficiency = false;
      if (this.selectedDataPoints[0]?.id === undefined) { this.selectedDataPoints.shift(); }
      for (let i = this.defaultTraceCount; i < this.defaultTraceCount + 2; ++i) {
        if (this.efficiencyChart.data[i]) { this.efficiencyChart.data[i].x = []; this.efficiencyChart.data[i].y = []; }
      }
    }
  }


  getCurrentPoints(isUserDataPoint: boolean, userDataPointX?: number): Array<EfficiencyPoint> {
    let flowRateValue: number = isUserDataPoint ? userDataPointX : this.efficiencyForm.controls.flowRate.value;
    let points: Array<EfficiencyPoint> = [];
    let efficiencyMax = this.calculateYmax(flowRateValue);
    let efficiencyAvg = this.calculateYaverage(flowRateValue);

    if (Number.isFinite(efficiencyMax) && Number.isFinite(efficiencyAvg) && efficiencyMax >= 0 && efficiencyMax <= 100 && efficiencyAvg >= 0 && efficiencyAvg <= 100) {
      points.push({
        calculationMethod: 'hi-2020-pchip',
      id: undefined,
        pairId: undefined,
        x: flowRateValue,
        y: efficiencyMax,
        avgMaxEffColumn: this.getAvgMaxEffColumn(efficiencyMax, efficiencyAvg)
      });
    }
    if (points.length && efficiencyAvg >= 0) {
      points.push({
        calculationMethod: 'hi-2020-pchip',
      id: undefined,
        x: flowRateValue,
        y: efficiencyAvg,
        avgMaxEffColumn: undefined
      });
    }

    return points;
  }

  createDataPoints(graphData) {
    let dataPoints: EfficiencyPoint[] = this.getCurrentPoints(true, graphData.points[0].x);
    if (dataPoints.length < 2) { return; }

    let maximumPoint: EfficiencyPoint = {
      calculationMethod: 'hi-2020-pchip',
      id: undefined,
      pairId: undefined,
      pointColor: this.getPointColor(0),
      x: dataPoints[0].x,
      y: dataPoints[0].y,
      name: 'Maximum',
      avgMaxEffColumn: this.getAvgMaxEffColumn(dataPoints[1].y, dataPoints[0].y)
    }
    
    let maximumPointTrace = this.achievableEfficiencyService.getTraceDataFromPoint(maximumPoint);
    let hoverTemplate = 'Flow Rate' + ': %{x} <br>' + 'Maximum' + ': %{y:.2r}% <br>' + '<extra></extra>';
    maximumPointTrace.hovertemplate = hoverTemplate;

    let averagePoint: EfficiencyPoint = {
      calculationMethod: 'hi-2020-pchip',
      id: undefined,
      pointColor: this.getPointColor(1),
      x: dataPoints[1].x,
      y: dataPoints[1].y,
      name: 'Average'
    }
    let averagePointTrace: EfficiencyTrace = this.achievableEfficiencyService.getTraceDataFromPoint(averagePoint);
    hoverTemplate = 'Flow Rate' + ': %{x} <br>' + 'Average' + ': %{y:.2r}% <br>' + '<extra></extra>';
    averagePointTrace.hovertemplate = hoverTemplate;
    
    maximumPointTrace.id = maximumPointTrace.id;
    maximumPointTrace.pairId = averagePointTrace.id;
    maximumPoint.id = maximumPointTrace.id;
    maximumPoint.pairId = averagePointTrace.id;

    this.selectedDataPoints.push(maximumPoint);
    this.dataPointTraces.push(maximumPointTrace, averagePointTrace);

    this.newPlot();
    this.cd.detectChanges();
    this.save();
  }

  deleteDataPoint(deletePoint: EfficiencyPoint, index: number) {
    this.dataPointTraces = this.dataPointTraces.filter(trace => { return trace.id != deletePoint.id && trace.id != deletePoint.pairId});
    this.selectedDataPoints.splice(index, 1);
    this.newPlot();
    this.cd.detectChanges();
    this.save();
  }


  setXRange() {
    const pumpType = this.efficiencyForm.controls.pumpType.value;
    const limits = this.psatService.pumpEfficiencyLimits(pumpType, this.settings);
    const range = {min: limits.supported ? limits.minimumFlowRate : 0,
      max: limits.supported ? limits.maximumFlowRate : 0};
    const usLimits = this.psatService.pumpEfficiencyLimits(pumpType);
    const stepInGpm = usLimits.minimumFlowRate <= 5000 ? 10 : usLimits.maximumFlowRate <= 50000 ? 100 : 250;
    const intervals = usLimits.supported
      ? Math.ceil((usLimits.maximumFlowRate - usLimits.minimumFlowRate) / stepInGpm) : 0;
    const savedFlows = this.selectedDataPoints?.filter(point => point.calculationMethod === 'legacy' && Number.isFinite(point.x))
      .map(point => point.x) ?? [];
    this.efficiencyChart.layout.xaxis.range = [Math.min(range.min, ...savedFlows), Math.max(range.max, ...savedFlows)];
    return {range, intervals};
  }

  calculateYaverage(flow: number) {
    if (this.checkForm()) {
      let tmpResults = this.psatService.pumpEfficiency(
        this.efficiencyForm.controls.pumpType.value,
        flow,
        this.efficiencyForm.controls.rpm.value,
        this.efficiencyForm.controls.kinematicViscosity.value,
        this.efficiencyForm.controls.stageCount.value,
        this.efficiencyForm.controls.head.value,
        this.efficiencyForm.controls.pumpEfficiency.value,
        this.settings
      );
      return tmpResults.average * 100;
    } else { return NaN; }
  }

  calculateYmax(flow: number) {
    if (this.checkForm()) {
      let tmpResults = this.psatService.pumpEfficiency(
        this.efficiencyForm.controls.pumpType.value,
        flow,
        this.efficiencyForm.controls.rpm.value,
        this.efficiencyForm.controls.kinematicViscosity.value,
        this.efficiencyForm.controls.stageCount.value,
        this.efficiencyForm.controls.head.value,
        this.efficiencyForm.controls.pumpEfficiency.value,
        this.settings
      );
      return tmpResults.max * 100;
    } else { return NaN; }
  }

  getAvgData(): TraceCoordinates {
    return this.getEfficiencyData(flow => this.calculateYaverage(flow));
  }

  getMaxData(): TraceCoordinates {
    return this.getEfficiencyData(flow => this.calculateYmax(flow));
  }

  private getEfficiencyData(calculate: (flow: number) => number): TraceCoordinates {
    const {range, intervals} = this.setXRange();
    const data: TraceCoordinates = {x: [], y: []};
    if (!this.checkForm() || !intervals) { return data; }
    const {pumpType, rpm, head, stageCount} = this.efficiencyForm.getRawValue();
    const limits = this.psatService.pumpEfficiencyLimits(pumpType);
    const speedAtMinimumFlow = this.psatService.pumpSpecificSpeed(
      pumpType, rpm, range.min, head, this.settings, stageCount);
    if (!Number.isFinite(speedAtMinimumFlow) || speedAtMinimumFlow <= 0) { return data; }
    // For fixed speed and head, specific speed varies with the square root of flow.
    const minimumSpeedFlow = range.min * (limits.minimumSpecificSpeed / speedAtMinimumFlow) ** 2;
    const maximumSpeedFlow = range.min * (limits.maximumSpecificSpeed / speedAtMinimumFlow) ** 2;
    const min = Math.max(range.min, minimumSpeedFlow);
    const max = Math.min(range.max, maximumSpeedFlow);
    if (min > max) { return data; }
    const appendPoint = (flow: number) => {
      const efficiency = calculate(flow);
      if (Number.isFinite(efficiency) && efficiency >= 0 && efficiency <= 100) {
        data.x.push(flow);
        data.y.push(efficiency);
      }
    };
    const sampleIntervals = Math.max(1, Math.ceil(intervals * (max - min) / (range.max - range.min)));
    // A computed speed boundary can round outward when the Suite evaluates it.
    // Sample a few machine-precision steps inside that boundary. Keep exact style limits.
    const first = min > range.min ? min * (1 + 4 * Number.EPSILON) : min;
    const last = max < range.max ? max * (1 - 4 * Number.EPSILON) : max;
    if (first < last) {
      for (let index = 0; index < sampleIntervals; index++) {
        appendPoint(first + (last - first) * index / sampleIntervals);
      }
    }
    appendPoint(Math.max(min, last));
    return data;
  }

  checkForm() {
    if (
      this.efficiencyForm.controls.pumpType.status === 'VALID' &&
      this.efficiencyForm.controls.flowRate.status === 'VALID' &&
      this.efficiencyForm.controls.rpm.status === 'VALID' &&
      this.efficiencyForm.controls.kinematicViscosity.status === 'VALID' &&
      this.efficiencyForm.controls.stageCount.status === 'VALID' &&
      this.efficiencyForm.controls.head.status === 'VALID' &&
      this.efficiencyForm.controls.pumpEfficiency.status === 'VALID' &&
      this.efficiencyForm.controls.pumpType.value !== 'Specified Optimal Efficiency'
    ) {
      return true;
    } else {
      return false;
    }
  }

  updateTableString() {
    this.dataSummaryTableString = this.dataSummaryTable.nativeElement.innerText;
  }

  expandChart() {
    this.expanded = true;
    this.hideTooltip('btnExpandChart');
    this.hideTooltip('btnCollapseChart');
    setTimeout(() => {
      this.newPlot();
    }, 100);
  }

  contractChart() {
    this.expanded = false;
    this.hideTooltip('btnExpandChart');
    this.hideTooltip('btnCollapseChart');
    setTimeout(() => {
      this.newPlot();
    }, 100);
  }


  hideTooltip(btnType: string) {
    if (btnType === 'btnExpandChart') {
      this.hoverBtnExpand = false;
      this.displayExpandTooltip = false;
    }
    else if (btnType === 'btnCollapseChart') {
      this.hoverBtnCollapse = false;
      this.displayCollapseTooltip = false;
    }
    else if (btnType === 'btnGridLines') {
      this.hoverBtnGridLines = false;
      this.displayGridLinesTooltip = false;
    }
  }

  initTooltip(btnType: string) {
    if (btnType === 'btnExpandChart') {
      this.hoverBtnExpand = true;
    }
    else if (btnType === 'btnCollapseChart') {
      this.hoverBtnCollapse = true;
    }
    else if (btnType === 'btnGridLines') {
      this.hoverBtnGridLines = true;
    }
    setTimeout(() => {
      this.checkHover(btnType);
    }, 200);
  }

  checkHover(btnType: string) {
    if (btnType === 'btnExpandChart') {
      if (this.hoverBtnExpand) {
        this.displayExpandTooltip = true;
      }
      else {
        this.displayExpandTooltip = false;
      }
    }
    else if (btnType === 'btnGridLines') {
      if (this.hoverBtnGridLines) {
        this.displayGridLinesTooltip = true;
      }
      else {
        this.displayGridLinesTooltip = false;
      }
    }
    else if (btnType === 'btnCollapseChart') {
      if (this.hoverBtnCollapse) {
        this.displayCollapseTooltip = true;
      }
      else {
        this.displayCollapseTooltip = false;
      }
    }
  }

  toggleGrid() {
    let showingGridX: boolean = this.efficiencyChart.layout.xaxis.showgrid;
    let showingGridY: boolean = this.efficiencyChart.layout.yaxis.showgrid;
    this.efficiencyChart.layout.xaxis.showgrid = !showingGridX;
    this.efficiencyChart.layout.yaxis.showgrid = !showingGridY;
    this.updateChart();
  }

  getPointColor(index: number, getRandom = false) {
    let color = index % 2 === 0? this.pointColors[0] : this.pointColors[1]
    if(!getRandom) {
      return color;
    }
    // return this.getRandomOpacity(color);
    return this.pointColors[(this.dataPointTraces.length + 1) % this.pointColors.length];
  }

  getAvgMaxEffColumn(avg: number, max: number) {
    avg = this.psatService.roundVal(avg, 2);
    max = this.psatService.roundVal(max, 2);
    return `${avg} - ${max}`;
  }

//   getRandomOpacity(pointColor: string) {
//     const sanitizedHex = pointColor.replace("#", "");
//     const bigint = parseInt(sanitizedHex, 16);
//     const r = (bigint >> 16) & 255;
//     const g = (bigint >> 8) & 255;
//     const b = bigint & 255;

//     const minOpacity = 0.3; 
//     const maxOpacity = 0.9;
//     const opacity = Math.random() * (maxOpacity - minOpacity) + minOpacity;

//     return `rgba(${r}, ${g}, ${b}, ${opacity.toFixed(2)})`;
// }

}
