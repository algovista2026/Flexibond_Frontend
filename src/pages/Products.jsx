import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Bar, Doughnut, Pie } from 'react-chartjs-2';
import { FiBox, FiLayers, FiGrid, FiDroplet, FiArrowUp, FiArrowDown } from 'react-icons/fi';
import KPICard from '../components/KPICard';
import ChartCard from '../components/ChartCard';
import FilterBar from '../components/FilterBar';
import AIInsightButton from '../components/AIInsightButton';
import ExportControls from '../components/ExportControls';
import GlobalSearch from '../components/GlobalSearch';
import NotificationPanel from '../components/NotificationPanel';
import ScrollColumnChart from '../components/ScrollColumnChart';
import ScrollRowChart from '../components/ScrollRowChart';
import {
  getTopProducts,
  getProductClients,
  getCategoryBreakdown,
  getColourAnalysis,
  getSizeAnalysis,
  getFilters,
  getGradeBreakdown,
  getGroupBreakdown,
  getZoneAnalysis,
  getMasterBreakdown
} from '../services/api';

import { KPISkeleton, ChartSkeleton, TableSkeleton } from '../components/Skeleton';
import { formatINRShort, formatShort, ratePerFoot, qtyInSqFt, RATE_PER_FOOT_DIVISOR } from '../utils/numberFormat';
import { seedFilters, setGlobalFilters, clearGlobalFilters } from '../utils/globalFilters';
import { mergeFilterOptions } from '../utils/filterOptionsCache';
import { PALETTES, ACCENTS, pieColors } from '../utils/chartPalettes';
import { th } from '../utils/thHeader';
import { isGlobalAdmin } from '../utils/roles';

const Products = () => {
  const location = useLocation();
  const user = JSON.parse(sessionStorage.getItem('flexibond_user') || '{}');
  const globalAdmin = isGlobalAdmin(user);
  const [loading, setLoading] = useState(true);
  const [metric, setMetric] = useState('revenue');
  const [sortOrder, setSortOrder] = useState(-1); // -1 for Top, 1 for Bottom
  const [filters, setFilters] = useState(seedFilters({
    startDate: '', endDate: '', salesperson: [], category: [], state: [], grade: [], zone: [], group: [],
    format: '', product: '', thickness: [], dimensions: '', group1: [], master: [], company: [], branch: [],
    colour: [], batch: []
  }));
  const [filterOptions, setFilterOptions] = useState({});
  const [data, setData] = useState({
    products: null,
    allProducts: null,
    categories: null,
    colours: null,
    thickness: null,
    dimensions: null,
    zones: null,
    grades: null,
    groups: null,
    masters: null
  });
  // Search box for the full "All Products" table (client-side filter over allProducts).
  const [tableSearch, setTableSearch] = useState('');
  // Per-product drill-down (2026-09-24): which CLIENTS are pulling a product's average rate down.
  // ⚠️ Named `clientRates*`, NOT `drill*` — this page already has three unrelated drill-downs
  // (group pie, colour pie, and now this), and a bare `drillLoading` already belongs to the group
  // pie a few lines below.
  const [drillProduct, setDrillProduct] = useState(null);
  const [clientRates, setClientRates] = useState(null);
  const [clientRatesLoading, setClientRatesLoading] = useState(false);
  // Drill-down pie: which group is expanded, and its per-product distribution.
  const [drillGroup, setDrillGroup] = useState(null);
  const [drillData, setDrillData] = useState(null);
  const [drillLoading, setDrillLoading] = useState(false);
  // Colour → Category drill-down: which colour is expanded + its per-category distribution.
  const [drillColour, setDrillColour] = useState(null);
  const [colourDrillData, setColourDrillData] = useState(null);
  const [colourDrillLoading, setColourDrillLoading] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const sortBy = metric === 'revenue' ? 'totalAmount' : 'totalQty';
      const [productsRes, allProductsRes, catRes, colourRes, sizeRes, zoneRes, gradeRes, groupRes, masterRes, filtersRes] = await Promise.all([
        getTopProducts({ ...filters, limit: 15, sortBy, sortOrder }),
        getTopProducts({ ...filters, limit: 'all', sortBy, sortOrder }),
        getCategoryBreakdown({ ...filters, sortBy }),
        getColourAnalysis({ ...filters, limit: 'all', sortBy }), // every colour — the chart scrolls
        getSizeAnalysis({ ...filters, sortBy }),
        getZoneAnalysis(filters),
        getGradeBreakdown(filters),
        getGroupBreakdown(filters),
        getMasterBreakdown(filters),
        getFilters(filters)
      ]);

      setData({
        products: productsRes.data.data,
        allProducts: allProductsRes.data.data,
        categories: catRes.data.data,
        colours: colourRes.data.data,
        thickness: sizeRes.data.data.thickness,
        dimensions: sizeRes.data.data.dimensions,
        zones: zoneRes.data.data?.zones || [],
        grades: gradeRes.data.data || [],
        groups: groupRes.data.data || [],
        masters: masterRes.data.data || []
      });
      // Any filter/metric change invalidates the open drill-downs.
      setDrillGroup(null);
      setDrillData(null);
      setDrillColour(null);
      setColourDrillData(null);
      setFilterOptions(mergeFilterOptions(filtersRes.data.data));
    } catch (error) {
      console.error('Error fetching product data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Pick up filters from navigation state (Global Search redirection)
    if (location.state?.filters) {
      setFilters(prev => ({ ...prev, ...location.state.filters }));
      // Clear state so it doesn't re-apply on every render
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  useEffect(() => { fetchData(); }, [filters, metric, sortOrder]);

  // Fetch the per-client breakdown for the expanded product. Re-runs on `filters` too, so the
  // drill-down always agrees with the row above it rather than going stale behind a filter change.
  useEffect(() => {
    if (!drillProduct) { setClientRates(null); setClientRatesLoading(false); return; }
    let cancelled = false;
    setClientRatesLoading(true);
    getProductClients(drillProduct, filters)
      .then(res => { if (!cancelled) { setClientRates(res.data.data || null); setClientRatesLoading(false); } })
      .catch(() => { if (!cancelled) { setClientRates(null); setClientRatesLoading(false); } });
    return () => { cancelled = true; };
  }, [drillProduct, filters]);

  const handleFilterChange = (newFilters, clear = false) => {
    if (clear) {
      const reset = {
        startDate: '', endDate: '', salesperson: [], category: [], state: [], grade: [], zone: [], group: [],
        format: '', product: '', thickness: [], dimensions: '', group1: [], master: [], company: [], branch: [],
        colour: [], batch: []
      };
      clearGlobalFilters(); // filters are universal — clearing here clears them everywhere.
      setFilters(reset);
    } else {
      setFilters(prev => {
        const next = { ...prev, ...newFilters };
        setGlobalFilters(next); // persist so the whole filter set carries across pages.
        return next;
      });
    }
  };

  // Drill into a group slice → fetch that group's per-product distribution for the 2nd pie.
  const handleGroupDrill = async (group) => {
    if (!group) return;
    if (group === drillGroup) { setDrillGroup(null); setDrillData(null); return; } // toggle off
    setDrillGroup(group);
    setDrillLoading(true);
    try {
      const res = await getGroupBreakdown({ ...filters, drillGroup: group });
      setDrillData(res.data.data || []);
    } catch (error) {
      console.error('Error fetching group drill-down:', error);
      setDrillData([]);
    } finally {
      setDrillLoading(false);
    }
  };

  // Drill into a colour bar → fetch the Category (group) distribution WITHIN that colour by
  // adding the colour to the filter set and reusing the group-breakdown aggregation.
  const handleColourDrill = async (colour) => {
    if (colour == null || colour === '') return;
    if (colour === drillColour) { setDrillColour(null); setColourDrillData(null); return; } // toggle off
    setDrillColour(colour);
    setColourDrillLoading(true);
    try {
      const res = await getGroupBreakdown({ ...filters, colour: [colour] });
      setColourDrillData(res.data.data || []);
    } catch (error) {
      console.error('Error fetching colour drill-down:', error);
      setColourDrillData([]);
    } finally {
      setColourDrillLoading(false);
    }
  };

  const formatCurrency = (val) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val || 0);
  const formatNumber = (val) => new Intl.NumberFormat('en-IN').format(val || 0);
  const metricLabel = metric === 'revenue' ? 'Revenue' : 'Quantity';
  // Single-bracket title suffix (Title Case brackets, client request 2026-07-27).
  const titleTag = metric === 'revenue' ? ' (Revenue Excl. Taxes)' : ' (Quantity)';
  const axisFmt = (v) => metric === 'revenue' ? formatINRShort(v) : formatShort(v);
  const valScale = { ticks: { callback: v => axisFmt(v) } };
  const metricTooltip = { callbacks: { label: (ctx) => ` ${ctx.dataset.label ? ctx.dataset.label + ': ' : ''}${metric === 'revenue' ? formatCurrency(ctx.raw) : formatNumber(ctx.raw)}` } };

  // KPI summaries — unique-product count reflects the full filtered set, not just the top 15.
  const totalProducts = data.allProducts?.length ?? (data.products?.length || 0);
  const totalCategories = data.categories?.length || 0;
  const totalColours = data.colours?.length || 0;
  const topProduct = data.products?.[0] || null;
  // Total Quantity Sold — sum of qty across the full filtered product set (TotQty).
  const totalQtySold = (data.allProducts || []).reduce((s, p) => s + (p.totalQty || 0), 0);
  // Total revenue (excl. taxes) across the full filtered product set — same source as the table's
  // Revenue (Excl. Taxes) column, so the KPI and the table always agree.
  const totalRevenueExcl = (data.allProducts || []).reduce((s, p) => s + (p.totalAmount || 0), 0);
  // Top-product name can be very long — scale the KPI value font to fit on one/two lines.
  const topProductName = topProduct ? String(topProduct._id) : 'N/A';
  const topProductFont = topProductName.length > 34 ? '0.82rem'
    : topProductName.length > 24 ? '1rem'
    : topProductName.length > 16 ? '1.2rem' : '1.5rem';

  // Full products table (all filtered products) with a client-side search.
  const tableProducts = (data.allProducts || []).filter(p =>
    !tableSearch.trim() ||
    String(p._id).toLowerCase().includes(tableSearch.trim().toLowerCase()) ||
    String(p.category || '').toLowerCase().includes(tableSearch.trim().toLowerCase())
  );

  // Chart data
  const productsChartData = {
    labels: data.products?.map(d => d._id) || [],
    datasets: [{
      label: metricLabel,
      data: data.products?.map(d => metric === 'revenue' ? d.totalAmount : d.totalQty) || [],
      backgroundColor: 'var(--primary-400)',
      borderRadius: 4
    }]
  };

  // Master-wise pie (ACP / PVC-WPC / SOFFIT …) — the headline product classification.
  const masterChartData = {
    labels: data.masters?.map(d => d._id) || [],
    datasets: [{
      label: metricLabel,
      data: data.masters?.map(d => metric === 'revenue' ? d.totalAmount : d.totalQty) || [],
      backgroundColor: pieColors('master', (data.masters || []).length),
      borderWidth: 2,
      borderColor: '#fff'
    }]
  };

  // Sub-Category doughnut — BLUE palette (reserved for sub-categories, client favourite).
  const catChartData = {
    labels: data.categories?.map(d => d._id || 'Unknown') || [],
    datasets: [{
      label: metricLabel,
      data: data.categories?.map(d => metric === 'revenue' ? d.totalAmount : d.totalQty) || [],
      backgroundColor: pieColors('subcategory', (data.categories || []).length),
      borderWidth: 0
    }]
  };

  // Colour chart: ALL colours are fetched (so the % is a share of every colour sold), but only those
  // with at least 0.5 % of the total are drawn (client request 2026-12-22) — the long tail of ~700
  // tiny colours made an unreadable chart. Rows scroll inside the card when they outgrow it.
  const colourVal = d => (metric === 'revenue' ? d.totalAmount : d.totalQty) || 0;
  const colourTotal = (data.colours || []).reduce((s, d) => s + colourVal(d), 0);
  const shownColours = (data.colours || []).filter(d => colourTotal > 0 && colourVal(d) / colourTotal >= 0.005);
  const colourChartHeight = Math.max(shownColours.length * 34, 260);

  const coloursChartData = {
    labels: shownColours.map(d => d._id),
    datasets: [{
      label: metricLabel,
      data: shownColours.map(colourVal),
      backgroundColor: ACCENTS.colour,
      borderRadius: 4
    }]
  };

  const zoneChartData = {
    labels: data.zones?.map(z => z._id) || [],
    datasets: [{
      label: metricLabel,
      data: data.zones?.map(z => metric === 'revenue' ? z.totalRevenue : z.totalQty) || [],
      backgroundColor: ACCENTS.zone,
      borderRadius: 4
    }]
  };

  const gradeChartData = {
    labels: data.grades?.map(g => g._id) || [],
    datasets: [{
      label: metricLabel,
      data: data.grades?.map(g => metric === 'revenue' ? g.totalAmount : g.totalQty) || [],
      backgroundColor: pieColors('pastelAlt', (data.grades || []).length),
      borderWidth: 2,
      borderColor: '#fff'
    }]
  };

  // Category distribution pie (FB / FM / FN / Base …, field `group`) — muted palette (trial). Drill in.
  const groupChartData = {
    labels: data.groups?.map(g => g._id) || [],
    datasets: [{
      label: metricLabel,
      data: data.groups?.map(g => metric === 'revenue' ? g.totalAmount : g.totalQty) || [],
      backgroundColor: pieColors('pastel', (data.groups || []).length),
      borderWidth: 2,
      borderColor: '#fff'
    }]
  };
  const groupDrillChartData = {
    labels: drillData?.map(d => d._id) || [],
    datasets: [{
      label: metricLabel,
      data: drillData?.map(d => metric === 'revenue' ? d.totalAmount : d.totalQty) || [],
      backgroundColor: pieColors('pastel', (drillData || []).length),
      borderWidth: 2,
      borderColor: '#fff'
    }]
  };
  // Colour drill-down: Category (group) distribution within the selected colour — matches the
  // Category-wise Distribution pie's palette (`pastel`) instead of the old grey shades.
  const colourDrillChartData = {
    labels: colourDrillData?.map(d => d._id || '—') || [],
    datasets: [{
      label: metricLabel,
      data: colourDrillData?.map(d => metric === 'revenue' ? d.totalAmount : d.totalQty) || [],
      backgroundColor: pieColors('pastel', (colourDrillData || []).length),
      borderWidth: 2,
      borderColor: '#fff'
    }]
  };
  const piePctTooltip = {
    callbacks: {
      label: (ctx) => {
        const val = ctx.raw || 0;
        const total = ctx.dataset.data.reduce((a, b, i) => a + (ctx.chart.getDataVisibility(i) ? b : 0), 0);
        const pct = total > 0 ? ((val / total) * 100).toFixed(1) : 0;
        return ` ${ctx.label}: ${metric === 'revenue' ? formatCurrency(val) : formatNumber(val)} (${pct}%)`;
      }
    }
  };

  const thicknessChartData = {
    labels: data.thickness?.map(d => d.label) || [],
    datasets: [{
      label: metricLabel,
      data: data.thickness?.map(d => metric === 'revenue' ? d.totalAmount : d.totalQty) || [],
      backgroundColor: '#8b5cf6',
      borderRadius: 4
    }]
  };

  const dimensionsChartData = {
    labels: data.dimensions?.map(d => d.label) || [],
    datasets: [{
      label: metricLabel,
      data: data.dimensions?.map(d => metric === 'revenue' ? d.totalAmount : d.totalQty) || [],
      backgroundColor: ACCENTS.dimension,
      borderRadius: 4
    }]
  };

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <h1>Product Analytics</h1>
          <p>Detailed breakdown of products, categories, colours, and dimensions</p>
        </div>
        <div className="page-controls">
          <GlobalSearch onSearchSelect={(res) => setFilters(prev => ({ ...prev, ...res }))} />
          <ExportControls pageTitle="Product_Analytics" />
          {globalAdmin && <NotificationPanel />}

          <div className="metric-toggle">
            <button onClick={() => setMetric('revenue')} style={{ padding: '6px 16px', borderRadius: '6px', border: 'none', background: metric === 'revenue' ? '#fff' : 'transparent', boxShadow: metric === 'revenue' ? 'var(--shadow-sm)' : 'none', fontWeight: 600, cursor: 'pointer', color: metric === 'revenue' ? 'var(--primary-600)' : 'var(--text-secondary)' }}>Revenue</button>
            <button onClick={() => setMetric('qty')} style={{ padding: '6px 16px', borderRadius: '6px', border: 'none', background: metric === 'qty' ? '#fff' : 'transparent', boxShadow: metric === 'qty' ? 'var(--shadow-sm)' : 'none', fontWeight: 600, cursor: 'pointer', color: metric === 'qty' ? 'var(--primary-600)' : 'var(--text-secondary)' }}>Quantity</button>
          </div>
        </div>
      </div>

      <FilterBar showBatch filters={filters} options={filterOptions} onFilterChange={handleFilterChange} showGroup />

      {data.products && (
        <div style={{ marginBottom: '24px' }}>
          <AIInsightButton 
            contextData={{ totalProducts, totalCategories, totalColours, totalRevenueExcl, topProduct: topProduct?._id, sortOrder: sortOrder === -1 ? 'Top' : 'Bottom' }}
            contextType="Products Dashboard Overview" 
            title={`Generate AI ${sortOrder === -1 ? 'Top' : 'Bottom'} Products Summary`} 
            isBanner={true} 
          />
        </div>
      )}

      {loading && !data.products ? (
        <KPISkeleton />
      ) : (
        <div className="kpi-grid">
          {/* Top Product — font scales to the (sometimes very long) product name, full name on hover. */}
          <div className="kpi-card">
            <div className="kpi-label">{sortOrder === -1 ? 'Top Product' : 'Bottom Product'}</div>
            <div className="kpi-value" style={{ fontSize: topProductFont, lineHeight: 1.2, wordBreak: 'break-word' }} title={topProductName}>{topProductName}</div>
          </div>
          <KPICard title="Unique Products" value={formatNumber(totalProducts)} />
          <KPICard title="Total Quantity Sold" value={formatNumber(totalQtySold)} subtext="TotQty across filtered products" />
          <KPICard title="Sub-Categories" value={formatNumber(totalCategories)} />
          <KPICard title="Revenue (Excl. Taxes)" value={formatCurrency(totalRevenueExcl)} subtext="Across filtered products" />
        </div>
      )}

      <div className="charts-grid">
        {loading && !data.products ? (
          <ChartSkeleton fullWidth />
        ) : (
          <ChartCard 
            title={`${sortOrder === -1 ? 'Top' : 'Bottom'} Products${titleTag}`}
            aiContext={data.products} 
            aiType={`${sortOrder === -1 ? 'Top' : 'Bottom'} Products`} 
            fullWidth
            extra={
              <button 
                onClick={() => setSortOrder(sortOrder === -1 ? 1 : -1)}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: '#fff',
                  color: sortOrder === -1 ? 'var(--primary-600)' : '#f59e0b',
                  fontWeight: 600,
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  transition: 'all 0.2s ease',
                  whiteSpace: 'nowrap'
                }}
              >
                {sortOrder === -1 ? <FiArrowUp size={14} /> : <FiArrowDown size={14} />}
                {sortOrder === -1 ? 'Top 15' : 'Bottom 15'}
              </button>
            }
          >
            <Bar
              data={productsChartData}
              options={{
                maintainAspectRatio: false,
                indexAxis: 'y',
                plugins: {
                  legend: { display: false },
                  tooltip: metricTooltip,
                  // Only the top/bottom 15 are drawn, but each bar's % must read as a share of ALL
                  // filtered products — pass the full-set total as the explicit denominator.
                  percentBar: { total: metric === 'revenue' ? totalRevenueExcl : totalQtySold }
                },
                scales: {
                  x: { ticks: { callback: v => axisFmt(v) } },
                  y: {
                    ticks: {
                      callback: function(value) {
                        const label = this.getLabelForValue(value);
                        return label && label.length > 18 ? label.substring(0, 16) + '...' : label;
                      },
                      font: { size: 10 }
                    }
                  }
                }
              }}
            />
          </ChartCard>
        )}

        {/* (1,2) Master-wise pie — headline product classification. Added 2026-08-03; the rest of
            the grid shifts down one cell so it starts below Top Products. */}
        {loading && !data.masters ? (
          <ChartSkeleton />
        ) : (data.masters && data.masters.length > 0) ? (
          <ChartCard title={`Master-wise${titleTag}`} aiContext={data.masters} aiType="Master-wise Distribution">
            <Pie
              data={masterChartData}
              options={{
                maintainAspectRatio: false,
                plugins: {
                  legend: { position: 'bottom', labels: { boxWidth: 12, padding: 14, font: { size: 12 } } },
                  tooltip: piePctTooltip,
                  percentBar: false
                }
              }}
            />
          </ChartCard>
        ) : null}

        {/* (2,2) Sub-Category doughnut — BLUE palette (reserved). Enlarged, scrollable legend
            with full name on hover so long sub-category names aren't cut off.
            ⚠️ The heading is FIXED — it used to name the selected sub-categories, which produced a
            four-line title that squashed the donut once a dozen were picked (client rejected the
            pattern outright, 2026-09-03). The legend already shows which sub-categories are in
            play; the title must not track the filters. */}
        {loading && !data.categories ? (
          <ChartSkeleton />
        ) : (
          <ChartCard
            title={`Sub-Category Wise Distribution${titleTag}`}
            aiContext={data.categories} aiType="Product Sub-Categories"
          >
            <div className="donut-container">
              <div style={{ flex: '1 1 55%', minWidth: 0, height: '100%' }}>
                <Doughnut
                  data={catChartData}
                  options={{
                    maintainAspectRatio: false,
                    cutout: '70%',
                    plugins: {
                      legend: { display: false },
                      tooltip: {
                        callbacks: {
                          label: (context) => {
                            const label = context.label || '';
                            const value = context.raw || 0;
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                            return ` ${label}: ${metric === 'revenue' ? formatCurrency(value) : formatNumber(value)} (${percentage}%)`;
                          }
                        }
                      }
                    }
                  }}
                />
              </div>
              <div className="custom-legend" style={{ flex: '0 0 42%', maxHeight: '100%', overflowY: 'auto', paddingRight: '6px' }}>
                {(data.categories || []).map((cat, i) => {
                  const val = metric === 'revenue' ? cat.totalAmount : cat.totalQty;
                  const total = (data.categories || []).reduce((acc, c) => acc + (metric === 'revenue' ? c.totalAmount : c.totalQty), 0);
                  const pct = total > 0 ? ((val / total) * 100).toFixed(1) : 0;
                  const color = PALETTES.subcategory[i % PALETTES.subcategory.length];
                  return (
                    <div key={i} className="legend-item" title={cat._id || 'Unknown'}>
                      <div className="legend-label">
                        <div className="legend-dot" style={{ background: color }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cat._id || 'Unknown'}</span>
                      </div>
                      <span className="legend-percentage">{pct}%</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </ChartCard>
        )}

        {/* (2,2) Grade-wise pie */}
        {loading && !data.grades ? (
          <ChartSkeleton />
        ) : (data.grades && data.grades.length > 0) ? (
          <ChartCard title={`Grade-wise Distribution${titleTag}`} aiContext={data.grades} aiType="Grade-wise Revenue Distribution">
            <Doughnut
              data={gradeChartData}
              options={{
                maintainAspectRatio: false,
                cutout: '35%',
                plugins: {
                  legend: { position: 'bottom', labels: { boxWidth: 12, padding: 14, font: { size: 12 } } },
                  tooltip: {
                    callbacks: {
                      label: (ctx) => {
                        const val = ctx.raw || 0;
                        const total = ctx.dataset.data.reduce((a, b, i) => a + (ctx.chart.getDataVisibility(i) ? b : 0), 0);
                        const pct = total > 0 ? ((val / total) * 100).toFixed(1) : 0;
                        return ` ${ctx.label}: ${metric === 'revenue' ? formatCurrency(val) : formatNumber(val)} (${pct}%)`;
                      }
                    }
                  }
                }
              }}
            />
          </ChartCard>
        ) : null}

        {/* (1,3) Category (group) drill-down pie — emerald palette. */}
        {loading && !data.groups ? (
          <ChartSkeleton />
        ) : (data.groups && data.groups.length > 0) ? (
          <div style={{ gridColumn: drillGroup ? '1 / -1' : 'auto', display: 'grid', gridTemplateColumns: drillGroup ? 'repeat(auto-fit, minmax(320px, 1fr))' : '1fr', gap: '20px' }}>
            <ChartCard
              title={`Category-wise Distribution${titleTag}`}
              aiContext={data.groups}
              aiType="Category-wise Distribution"
              extra={<span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Click a slice to drill in</span>}
            >
              <Pie
                data={groupChartData}
                options={{
                  maintainAspectRatio: false,
                  onClick: (_evt, elements) => {
                    if (elements && elements.length > 0) {
                      handleGroupDrill(data.groups[elements[0].index]?._id);
                    }
                  },
                  onHover: (evt, elements) => {
                    evt.native.target.style.cursor = elements && elements.length ? 'pointer' : 'default';
                  },
                  plugins: {
                    legend: { position: 'bottom', labels: { boxWidth: 12, padding: 14, font: { size: 12 } } },
                    tooltip: piePctTooltip
                  }
                }}
              />
            </ChartCard>

            {drillGroup && (
              drillLoading ? (
                <ChartSkeleton />
              ) : (
                <ChartCard
                  title={`${drillGroup} — Product Distribution${titleTag}`}
                  aiContext={drillData}
                  aiType={`Products within category ${drillGroup}`}
                  extra={
                    <button
                      onClick={() => { setDrillGroup(null); setDrillData(null); }}
                      style={{ border: '1px solid var(--border-color)', borderRadius: '6px', background: '#fff', color: 'var(--text-secondary)', cursor: 'pointer', fontWeight: 600, fontSize: '0.75rem', padding: '4px 10px' }}
                    >
                      ✕ Close
                    </button>
                  }
                >
                  {(drillData && drillData.length > 0) ? (
                    <Pie
                      data={groupDrillChartData}
                      options={{
                        maintainAspectRatio: false,
                        plugins: {
                          legend: { position: 'bottom', labels: { boxWidth: 12, padding: 12, font: { size: 11 } } },
                          tooltip: piePctTooltip
                        }
                      }}
                    />
                  ) : (
                    <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '40px 0' }}>No products in this category.</p>
                  )}
                </ChartCard>
              )
            )}
          </div>
        ) : null}

        {/* (2,3) By Zone */}
        {loading && !data.zones ? (
          <ChartSkeleton />
        ) : (data.zones && data.zones.length > 0) ? (
          <ChartCard title={`By Zone${titleTag}`} aiContext={data.zones} aiType="Zone-wise Revenue">
            <Bar
              data={zoneChartData}
              options={{
                maintainAspectRatio: false,
                plugins: { legend: { display: false }, tooltip: metricTooltip },
                scales: { y: valScale }
              }}
            />
          </ChartCard>
        ) : null}

        {/* (1,4) Thickness Preference — purple bars (reserved), horizontal scroll. */}
        {loading && !data.thickness ? (
          <ChartSkeleton />
        ) : (
          <ChartCard title={`Thickness/Section${titleTag}`} aiContext={data.thickness} aiType="Thickness Analysis">
            {/* Horizontally scrollable with a FROZEN y-axis so bars stay readable when scrolled. */}
            <ScrollColumnChart
              labels={data.thickness?.map(d => d.label) || []}
              values={data.thickness?.map(d => metric === 'revenue' ? d.totalAmount : d.totalQty) || []}
              label={metricLabel}
              color="#8b5cf6"
              yFmt={axisFmt}
              valueFmt={(v) => metric === 'revenue' ? formatCurrency(v) : formatNumber(v)}
            />
          </ChartCard>
        )}

        {/* (2,4) Colour Breakdown — teal bars. Click a colour to drill into its Category mix. */}
        {loading && !data.colours ? (
          <ChartSkeleton />
        ) : (
          <div style={{ gridColumn: drillColour ? '1 / -1' : 'auto', display: 'grid', gridTemplateColumns: drillColour ? 'repeat(auto-fit, minmax(320px, 1fr))' : '1fr', gap: '20px' }}>
            <ChartCard
              title={`Colour Breakdown${titleTag}`}
              aiContext={shownColours}
              aiType="Colour Breakdown"
              extra={<span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Colours with percentages less than 0.5% are left out · Click a bar to drill in</span>}
            >
              {/* ALL colours (was top 15, changed 2026-12-22): the card keeps its size and the bars
                  scroll vertically inside it, one fixed-height row per colour. */}
              <div style={{ position: 'absolute', inset: 0, overflowY: 'auto' }}>
              <div style={{ position: 'relative', height: `${colourChartHeight}px` }}>
              <Bar
                data={coloursChartData}
                options={{
                  maintainAspectRatio: false,
                  indexAxis: 'y',
                  onClick: (_evt, elements) => {
                    if (elements && elements.length > 0) {
                      handleColourDrill(shownColours[elements[0].index]?._id);
                    }
                  },
                  onHover: (evt, elements) => {
                    evt.native.target.style.cursor = elements && elements.length ? 'pointer' : 'default';
                  },
                  plugins: { legend: { display: false }, tooltip: metricTooltip, percentBar: { total: colourTotal } },
                  scales: { x: { ticks: { callback: v => axisFmt(v) } }, y: { ticks: { autoSkip: false } } }
                }}
              />
              </div>
              </div>
            </ChartCard>

            {drillColour && (
              colourDrillLoading ? (
                <ChartSkeleton />
              ) : (
                <ChartCard
                  title={`Colour ${drillColour} — Category-wise${titleTag}`}
                  aiContext={colourDrillData}
                  aiType={`Categories within colour ${drillColour}`}
                  extra={
                    <button
                      onClick={() => { setDrillColour(null); setColourDrillData(null); }}
                      style={{ border: '1px solid var(--border-color)', borderRadius: '6px', background: '#fff', color: 'var(--text-secondary)', cursor: 'pointer', fontWeight: 600, fontSize: '0.75rem', padding: '4px 10px' }}
                    >
                      ✕ Close
                    </button>
                  }
                >
                  {(colourDrillData && colourDrillData.length > 0) ? (
                    <Pie
                      data={colourDrillChartData}
                      options={{
                        maintainAspectRatio: false,
                        plugins: {
                          legend: { position: 'bottom', labels: { boxWidth: 12, padding: 12, font: { size: 11 } } },
                          tooltip: piePctTooltip
                        }
                      }}
                    />
                  ) : (
                    <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '40px 0' }}>No categories for this colour.</p>
                  )}
                </ChartCard>
              )
            )}
          </div>
        )}

        {/* (1,5) Dimensions Preference — orange bars, vertical scroll. */}
        {loading && !data.dimensions ? (
          <ChartSkeleton />
        ) : (data.dimensions && data.dimensions.length > 0) ? (
          <ChartCard title={`Dimensions Preference${titleTag}`} aiContext={data.dimensions} aiType="Size Dimensions Preference">
            {/* Vertically scrollable — many dimension rows crowd the y-axis. Absolute-fill the
                card body and give each row a fixed height so the content reliably overflows. */}
            <ScrollRowChart
              labels={data.dimensions.map(d => d.label)}
              values={data.dimensions.map(d => metric === 'revenue' ? d.totalAmount : d.totalQty)}
              label={metricLabel}
              color={ACCENTS.dimension}
              valueFmt={(v) => metric === 'revenue' ? formatCurrency(v) : formatNumber(v)}
              xFmt={axisFmt}
              barHeight={34}
            />
          </ChartCard>
        ) : null}

        {loading && !data.allProducts ? (
          <TableSkeleton />
        ) : (
          <div className="data-table-wrapper" style={{ gridColumn: '1 / -1' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                All Products {data.allProducts ? `(${tableProducts.length}${tableSearch.trim() ? ` of ${data.allProducts.length}` : ''})` : ''}
              </h3>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Search products…"
                  style={{ height: '38px', minWidth: '220px', padding: '0 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.9rem' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    const XLSX = window.XLSX;
                    if (!XLSX) { alert('Excel library failed to load. Check your connection and retry.'); return; }
                    const exportRows = tableProducts.map(p => ({
                      'Product Name': p._id,
                      'Category': p.group || '',
                      'Sub-Category': p.category || '',
                      'Quantity (Sq. Meters)': p.totalQty,
                      'Quantity (Sq.Feet)': qtyInSqFt(p.totalQty, p.master),
                      'Avg. Rate (Excl. Taxes)': p.avgRate,
                      'Avg. Rate / Sq.Ft (Excl. Taxes)': ratePerFoot(p.avgRate, p.master),
                      'Revenue (Excl. Taxes)': p.totalAmount,
                      'Revenue (Incl. Taxes)': p.totalAmountIncl
                    }));
                    const ws = XLSX.utils.json_to_sheet(exportRows);
                    const wb = XLSX.utils.book_new();
                    XLSX.utils.book_append_sheet(wb, ws, 'All Products');
                    const stamp = new Date().toISOString().split('T')[0];
                    XLSX.writeFile(wb, `All_Products_${stamp}.xlsx`);
                  }}
                  style={{ height: '38px', padding: '0 16px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--primary-600)', color: '#fff', fontSize: '0.9rem', fontWeight: 500, cursor: 'pointer' }}
                >
                  Download Excel
                </button>
              </div>
            </div>
            <div style={{ maxHeight: '460px', overflowY: 'auto' }}>
              {/* Fixed layout + colgroup so the extra Category / dual-revenue columns fit without
                  a horizontal scrollbar; headers wrap (taller header row), long names ellipsise. */}
              <table className="data-table" style={{ tableLayout: 'fixed' }}>
                {/* 9 columns since 2026-09-24 (Quantity Sq.Feet added). Re-proportioned to sum to
                    100% — the name/category columns gave up the width, since they ellipsise with a
                    title tooltip whereas a clipped number is unreadable. */}
                <colgroup>
                  <col style={{ width: '19%' }} />{/* Product Name */}
                  <col style={{ width: '10%' }} />{/* Category */}
                  <col style={{ width: '11%' }} />{/* Sub-Category */}
                  <col style={{ width: '8%' }} />{/* Quantity */}
                  <col style={{ width: '10%' }} />{/* Quantity (Sq.Feet) */}
                  <col style={{ width: '11%' }} />{/* Avg Rate */}
                  <col style={{ width: '11%' }} />{/* Avg Rate / Sq.Ft */}
                  <col style={{ width: '10%' }} />{/* Revenue excl */}
                  <col style={{ width: '10%' }} />{/* Revenue incl */}
                </colgroup>
                <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                  <tr>
                    <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>Product Name</th>
                    <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>Category</th>
                    <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>Sub-Category</th>
                    {/* Both quantity headers go through th(), which drops the bracketed unit onto
                        its own second line — so they align with the Revenue / Avg. Rate headers
                        beside them instead of being the only single-line ones in the row.
                        ⚠️ "(Sq. Meters)" is accurate for ACP only; see the note in numberFormat.js. */}
                    <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>{th('Quantity (Sq. Meters)')}</th>
                    <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>{th('Quantity (Sq.Feet)')}</th>
                    <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>{th('Avg. Rate (Excl. Taxes)')}</th>
                    <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>{th('Avg. Rate / Sq.Ft (Excl. Taxes)')}</th>
                    <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>{th('Revenue (Excl. Taxes)')}</th>
                    <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>{th('Revenue (Incl. Taxes)')}</th>
                  </tr>
                </thead>
                <tbody>
                  {tableProducts.map((p, i) => {
                    const clip = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };
                    const isOpen = drillProduct === p._id;
                    return (
                      // ⚠️ The ROW is not the control — only the Product Name cell is (client
                      // request 2026-09-24). The row keeps the open-state highlight so you can see
                      // which product is expanded, but carries no handler, so selecting text in the
                      // revenue columns or tapping a figure no longer toggles the panel.
                      <tr
                        key={i}
                        style={{
                          background: isOpen ? 'var(--primary-50, #eff6ff)' : undefined,
                          boxShadow: isOpen ? 'inset 3px 0 0 var(--primary-600)' : undefined,
                        }}
                      >
                        <td
                          className="product-drill-cell"
                          onClick={() => setDrillProduct(isOpen ? null : p._id)}
                          role="button"
                          tabIndex={0}
                          aria-expanded={isOpen}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDrillProduct(isOpen ? null : p._id); }
                          }}
                          title={`${isOpen ? 'Hide' : 'Show'} the per-client rate breakdown for ${p._id}`}
                          style={{ fontWeight: isOpen ? 700 : 500, cursor: 'pointer', ...clip }}
                        >
                          <span style={{ color: 'var(--primary-600)', marginRight: '6px', fontSize: '0.7rem' }}>{isOpen ? '\u25BC' : '\u25B6'}</span>
                          {p._id}
                        </td>
                        <td style={clip} title={p.group || '—'}>{p.group || '—'}</td>
                        <td style={clip} title={p.category || '—'}>{p.category || '—'}</td>
                        <td>{formatNumber(p.totalQty)}</td>
                        {/* ACP only — qty is in m² for ACP sheets; other masters aren't area-sold. */}
                        <td>{qtyInSqFt(p.totalQty, p.master)}</td>
                        <td>{formatCurrency(p.avgRate)}</td>
                        <td>{ratePerFoot(p.avgRate, p.master)}</td>
                        <td style={{ fontWeight: 600, color: 'var(--primary-600)', ...clip }}>{formatCurrency(p.totalAmount)}</td>
                        <td style={{ fontWeight: 600, ...clip }}>{formatCurrency(p.totalAmountIncl)}</td>
                      </tr>
                    );
                  })}
                  {tableProducts.length === 0 && (
                    <tr><td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '30px' }}>
                      {tableSearch.trim() ? 'No products match your search.' : 'No products for the current filters.'}
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── Per-client rate drill-down (2026-09-24) ────────────────────────────────────────
            Which customers are dragging the selected product's average selling rate down.
            Ascending by rate, so the worst offenders are the top rows. Rendered as its own card
            BELOW the All Products table rather than as an expanded row: the table above lives in a
            460px scroll box with `tableLayout: fixed`, so an inline panel would either be trapped
            inside that scroll area or forced into the parent's 8 fixed column widths. */}
        {drillProduct && (
          <div className="data-table-wrapper" style={{ gridColumn: '1 / -1' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ minWidth: 0 }}>
                <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Client Rates — {drillProduct}
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {clientRatesLoading
                    ? 'Loading…'
                    : clientRates
                      ? <>
                          {clientRates.clients.length} client{clientRates.clients.length === 1 ? '' : 's'} · lowest rate first ·
                          {' '}product average {formatCurrency(clientRates.overall.avgRate)}
                          {ratePerFoot(clientRates.overall.avgRate, clientRates.overall.master) !== '\u2014'
                            ? ` (${ratePerFoot(clientRates.overall.avgRate, clientRates.overall.master)} / sq.ft)`
                            : ''}
                        </>
                      : 'No data'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrillProduct(null)}
                style={{ height: '38px', padding: '0 14px', borderRadius: '8px', border: '1px solid var(--border-color)', background: '#fff', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                Close
              </button>
            </div>

            {clientRatesLoading ? (
              <TableSkeleton />
            ) : (
              <div style={{ maxHeight: '420px', overflowY: 'auto' }}>
                <table className="data-table" style={{ tableLayout: 'fixed' }}>
                  <colgroup>
                    <col style={{ width: '34%' }} />{/* Client */}
                    <col style={{ width: '11%' }} />{/* Orders */}
                    <col style={{ width: '13%' }} />{/* Quantity */}
                    <col style={{ width: '14%' }} />{/* Avg Rate */}
                    <col style={{ width: '14%' }} />{/* Avg Rate / Sq.Ft */}
                    <col style={{ width: '14%' }} />{/* vs product avg */}
                  </colgroup>
                  <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                    <tr>
                      <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>Client</th>
                      <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>Orders</th>
                      <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>Quantity</th>
                      <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>{th('Avg. Rate (Excl. Taxes)')}</th>
                      <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>{th('Avg. Rate / Sq.Ft (Excl. Taxes)')}</th>
                      <th style={{ whiteSpace: 'normal', verticalAlign: 'bottom' }}>vs Product Avg.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(clientRates?.clients || []).map((c, i) => {
                      const clip = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };
                      const avg = clientRates.overall.avgRate || 0;
                      // ⚠️ A client with zero NET quantity (bought then fully returned) has no
                      // rate at all — the API sends null rather than 0 precisely so it is not
                      // rendered as the cheapest buyer on the page. Show dashes and no verdict.
                      const hasRate = c.avgRate !== null && c.avgRate !== undefined;
                      const diff = hasRate ? c.avgRate - avg : 0;
                      // Guard the divide: a product whose overall average is 0 has no meaningful
                      // percentage to show, and would otherwise render Infinity / NaN.
                      const pct = hasRate && avg ? (diff / avg) * 100 : null;
                      const below = diff < 0;
                      const dash = <span style={{ color: 'var(--text-muted)' }}>—</span>;
                      return (
                        <tr key={i}>
                          <td style={{ fontWeight: 500, ...clip }} title={c._id}>{c._id}</td>
                          <td>{formatNumber(c.orderCount)}</td>
                          <td>{formatNumber(Math.round(c.totalQty))}</td>
                          <td>{hasRate ? formatCurrency(c.avgRate) : dash}</td>
                          <td>{hasRate ? ratePerFoot(c.avgRate, c.master || clientRates.overall.master) : dash}</td>
                          <td style={{ fontWeight: 700, color: pct === null ? undefined : (below ? '#dc2626' : '#16a34a'), ...clip }}
                              title={hasRate ? undefined : 'Net quantity is zero — bought and fully returned, so there is no realised rate'}>
                            {pct === null ? dash : `${below ? '' : '+'}${pct.toFixed(1)}%`}
                          </td>
                        </tr>
                      );
                    })}
                    {!clientRatesLoading && (!clientRates || clientRates.clients.length === 0) && (
                      <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '30px' }}>
                        No client data for this product under the current filters.
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Products;
