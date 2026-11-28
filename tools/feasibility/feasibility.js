/* Private estimate for Construction Edge conversations. Not tax, credit or valuation advice.
   Resident tax: ATO 2026–27 scale (15% from $18,201) plus a 2% Medicare levy.
   Medicare low-income reduction uses the latest published single thresholds ($28,011 / $35,013);
   separate 2026–27 thresholds were not published when this was written (November 2026).
   NSW transfer duty: Revenue NSW 2026/27 general scale, including residential premium duty. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof document !== 'undefined') {
    root.CEFeasibility = api;
    api.boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MEDICARE_LOWER = 28011;
  const MEDICARE_UPPER = 35013;

  const DEFAULT_ALLOWANCES = [
    { id: 'design', label: 'Design consultants', amount: 24000 },
    { id: 'contributions', label: 'Council / infrastructure contributions (s7.11 / s7.12)', amount: 20000 },
    { id: 'approvals', label: 'DA / CC and certification fees', amount: 12000 },
    { id: 'connections', label: 'Authority and utility connections', amount: 10000 },
    { id: 'finance', label: 'Finance costs', amount: 18000 },
    { id: 'contingency', label: 'Contingency', amount: 20000 },
    { id: 'holding', label: 'Holding costs', amount: 12000 },
    { id: 'other', label: 'Other deduction', amount: 0 }
  ];

  const DEFAULT_FORM = {
    price: 700000,
    weeklyRent: 700,
    interestPct: 7,
    lvrPct: 80,
    deposit: 140000,
    loanType: 'io',
    loanTerm: 30,
    dutyManual: false,
    duty: 25687,
    purchaseCosts: 4000,
    vacancyWeeks: 2,
    pmPct: 7.7,
    lettingWeeks: 1.1,
    lettingEveryYear: false,
    maintenance: 1500,
    insurance: 1500,
    rates: 2000,
    water: 1000,
    strata: 0,
    landTax: 0,
    otherAnnual: 0,
    expenseGrowthPct: 2.5,
    div43Linked: true,
    div43Cost: 400000,
    div43RatePct: 2.5,
    div40Cost: 40000,
    div40Method: 'prime',
    div40Life: 10,
    taxMode: 'brackets',
    otherIncome: 120000,
    directRatePct: 39,
    capitalGrowthPct: 3,
    rentGrowthPct: 3,
    holdYears: 10,
    sellPct: 2.2,
    sellFixed: 2000,
    cgtDiscountPct: 50,
    saleLinked: true,
    salePrice: 700000,
    devSellPct: 2.5,
    devSellFixed: 0,
    gstMode: 'margin',
    marginPct: 15,
    marginBasis: 'cost',
    buildCost: 400000,
    allowances: DEFAULT_ALLOWANCES.map(line => ({ ...line }))
  };

  function num(value) {
    const n = typeof value === 'number' ? value : Number(String(value).replace(/[$,\s]/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function roundDollar(value) {
    return Math.round(num(value));
  }

  function sum(items, read) {
    return items.reduce((total, item) => total + read(item), 0);
  }

  function growthFactor(rate, yearIndex) {
    const safe = rate <= -1 ? -0.999 : rate;
    return Math.pow(1 + safe, yearIndex);
  }

  function nswTransferDuty(value) {
    const v = num(value);
    if (v <= 0) return 0;
    const tiers = [
      { upTo: 18000, base: 0, from: 0, rate: 0.0125, minimum: 20 },
      { upTo: 38000, base: 225, from: 18000, rate: 0.015 },
      { upTo: 103000, base: 525, from: 38000, rate: 0.0175 },
      { upTo: 387000, base: 1662, from: 103000, rate: 0.035 },
      { upTo: 1290000, base: 11602, from: 387000, rate: 0.045 },
      { upTo: 3870000, base: 52237, from: 1290000, rate: 0.055 },
      { upTo: Infinity, base: 194137, from: 3870000, rate: 0.07 }
    ];
    const tier = tiers.find(item => v <= item.upTo) || tiers[tiers.length - 1];
    const duty = tier.base + (v - tier.from) * tier.rate;
    return tier.minimum ? Math.max(tier.minimum, duty) : duty;
  }

  function incomeTax(taxable) {
    const income = Math.max(0, num(taxable));
    if (income <= 18200) return 0;
    if (income <= 45000) return 0.15 * (income - 18200);
    if (income <= 135000) return 4020 + 0.30 * (income - 45000);
    if (income <= 190000) return 31020 + 0.37 * (income - 135000);
    return 51370 + 0.45 * (income - 190000);
  }

  function medicareLevy(taxable) {
    const income = Math.max(0, num(taxable));
    if (income <= MEDICARE_LOWER) return 0;
    if (income < MEDICARE_UPPER) return 0.1 * (income - MEDICARE_LOWER);
    return 0.02 * income;
  }

  function totalTax(taxable) {
    return incomeTax(taxable) + medicareLevy(taxable);
  }

  function amortiseYear(balance, annualRate, monthsLeft) {
    let remaining = num(balance);
    let months = Math.max(0, Math.round(num(monthsLeft)));
    if (remaining <= 0.005 || months <= 0) {
      return { interest: 0, principal: 0, balance: 0, monthsLeft: months };
    }
    const r = num(annualRate) / 12;
    const n = months;
    let payment;
    if (r === 0) payment = remaining / n;
    else {
      const factor = Math.pow(1 + r, n);
      payment = remaining * r * factor / (factor - 1);
    }
    let interest = 0;
    let principal = 0;
    const cycles = Math.min(12, months);
    for (let i = 0; i < cycles; i++) {
      const interestMonth = remaining * r;
      let principalMonth = payment - interestMonth;
      if (principalMonth > remaining) principalMonth = remaining;
      if (principalMonth < 0) principalMonth = 0;
      remaining -= principalMonth;
      interest += interestMonth;
      principal += principalMonth;
      months -= 1;
      if (remaining <= 0.005) {
        remaining = 0;
        break;
      }
    }
    return { interest, principal, balance: remaining, monthsLeft: months };
  }

  function irr(cashflows) {
    if (!cashflows.some(value => value > 0) || !cashflows.some(value => value < 0)) return null;
    const npv = rate => cashflows.reduce((total, cash, year) => total + cash / Math.pow(1 + rate, year), 0);
    let lo = -0.95;
    let hi = 1;
    let npvLo = npv(lo);
    let npvHi = npv(hi);
    let guard = 0;
    while (npvLo * npvHi > 0 && guard < 40) {
      hi *= 2;
      npvHi = npv(hi);
      guard += 1;
      if (hi > 1e6) return null;
    }
    if (npvLo * npvHi > 0) return null;
    for (let i = 0; i < 80; i++) {
      const mid = (lo + hi) / 2;
      const value = npv(mid);
      if (Math.abs(value) < 1e-5) return mid;
      if (npvLo * value <= 0) {
        hi = mid;
        npvHi = value;
      } else {
        lo = mid;
        npvLo = value;
      }
    }
    return (lo + hi) / 2;
  }

  function rentalTaxEffect(rentalResult, input) {
    if (input.taxMode === 'direct') {
      const rate = num(input.directRate);
      if (rentalResult < 0) return { saving: -rentalResult * rate, taxOnProfit: 0, unused: 0 };
      return { saving: 0, taxOnProfit: rentalResult * rate, unused: 0 };
    }
    const other = Math.max(0, num(input.otherIncome));
    const combined = other + rentalResult;
    const before = totalTax(other);
    const after = totalTax(Math.max(0, combined));
    if (rentalResult < 0) {
      return { saving: before - after, taxOnProfit: 0, unused: combined < 0 ? -combined : 0 };
    }
    return { saving: 0, taxOnProfit: after - before, unused: 0 };
  }

  function capitalGainsTax(discountedGain, baseIncome, input) {
    if (discountedGain <= 0) return 0;
    if (input.taxMode === 'direct') return discountedGain * num(input.directRate);
    const base = Math.max(0, num(baseIncome));
    return totalTax(base + discountedGain) - totalTax(base);
  }

  function solveDeveloper(input) {
    const sale = Math.max(0, num(input.sale));
    const selling = sale * num(input.devSellRate) + num(input.devSellFixed);
    const build = num(input.build);
    const allowances = (input.allowances || []).map(line => ({
      id: line.id,
      label: line.label || 'Allowance',
      amount: num(line.amount)
    }));
    const allowanceTotal = sum(allowances, line => line.amount);
    const costs = build + allowanceTotal;
    const marginRate = num(input.marginRate);
    const basis = input.marginBasis === 'revenue' ? 'revenue' : 'cost';
    if (basis === 'cost' && marginRate <= -0.999) {
      return { error: 'Margin on cost has to stay above −100% so the land residual can be solved.' };
    }

    const marginOn = land => (basis === 'revenue' ? marginRate * sale : marginRate * (land + costs + selling));
    const landForGst = gst => {
      if (basis === 'revenue') return sale - gst - selling - marginRate * sale - costs;
      return (sale - gst) / (1 + marginRate) - costs - selling;
    };

    let land;
    let gst;
    let margin;
    let gstNote = '';
    if (input.gstMode === 'none') {
      gst = 0;
      land = landForGst(0);
      margin = marginOn(land);
    } else if (input.gstMode === 'full') {
      gst = sale / 11;
      land = landForGst(gst);
      margin = marginOn(land);
    } else if (basis === 'revenue') {
      margin = marginRate * sale;
      land = (sale * (10 / 11) - selling - margin - costs) * (11 / 10);
      gst = (sale - land) / 11;
    } else {
      const denominator = 1 + marginRate - 1 / 11;
      land = (sale * (10 / 11) - (1 + marginRate) * (costs + selling)) / denominator;
      margin = marginOn(land);
      gst = (sale - land) / 11;
    }

    if (input.gstMode === 'margin' && (land < 0 || gst < 0)) {
      gst = sale / 11;
      land = landForGst(gst);
      margin = marginOn(land);
      gstNote = 'The residual land value is below zero, so margin-scheme GST is calculated as if the land cost is nil (one-eleventh of the sale price).';
    }

    const rateLabel = trimNumber(marginRate * 100);
    return {
      sale,
      selling,
      gst,
      margin,
      land,
      build,
      allowances,
      gstNote,
      sellingLabel: 'Selling costs',
      gstLabel: input.gstMode === 'none'
        ? 'GST (none)'
        : input.gstMode === 'full'
          ? 'GST (1/11 of the sale price)'
          : 'GST (margin scheme)',
      marginLabel: basis === 'revenue'
        ? 'Developer margin (' + rateLabel + '% of the sale price)'
        : 'Developer margin (' + rateLabel + '% of cost)'
    };
  }

  function presentDeveloper(solved) {
    if (!solved || solved.error) return solved;
    const sale = roundDollar(solved.sale);
    const lines = [
      { id: 'selling', label: solved.sellingLabel, amount: roundDollar(solved.selling) },
      { id: 'gst', label: solved.gstLabel, amount: roundDollar(solved.gst) },
      { id: 'margin', label: solved.marginLabel, amount: roundDollar(solved.margin) },
      { id: 'build', label: 'Build cost', amount: roundDollar(solved.build) }
    ].concat(solved.allowances.map(line => ({
      id: line.id,
      label: line.label,
      amount: roundDollar(line.amount)
    })));
    let remaining = sale;
    const presented = lines.map(line => {
      remaining -= line.amount;
      return {
        ...line,
        remaining,
        share: sale > 0 ? line.amount / sale : null
      };
    });
    return {
      sale,
      lines: presented,
      land: remaining,
      unroundedLand: solved.land,
      gstNote: solved.gstNote,
      marginLabel: solved.marginLabel,
      gstLabel: solved.gstLabel
    };
  }

  function projectInvestor(input) {
    const warnings = [];
    const price = Math.max(0, num(input.price));
    const requestedYears = Math.round(num(input.holdYears));
    const years = clamp(requestedYears, 1, 40);
    if (requestedYears !== years) warnings.push('The hold period is kept between 1 and 40 whole years.');
    const deposit = clamp(num(input.deposit), 0, price);
    const loan = Math.max(0, price - deposit);
    const lvr = price > 0 ? loan / price : 0;
    if (lvr > 0.8000001) {
      warnings.push('LVR is above 80%. Lenders mortgage insurance is not calculated. Add it to other purchase costs if it should count as cash invested.');
    }
    let capitalGrowth = num(input.capitalGrowth);
    let rentGrowth = num(input.rentGrowth);
    let expenseGrowth = num(input.expenseGrowth);
    if (capitalGrowth <= -1 || rentGrowth <= -1 || expenseGrowth <= -1) {
      warnings.push('A growth rate of −100% or worse is limited so values do not collapse through zero.');
    }
    const vacancy = clamp(num(input.vacancyWeeks), 0, 52);
    if (num(input.vacancyWeeks) !== vacancy) warnings.push('Vacancy is kept between 0 and 52 weeks.');
    const loanType = input.loanType === 'pi' ? 'pi' : 'io';
    const loanTermYears = Math.max(0, num(input.loanTermYears));
    if (loanType === 'pi' && loanTermYears < years) {
      warnings.push('The loan term is shorter than the hold. After the loan is repaid, later years have no interest and no principal.');
    }
    if (years === 1 && num(input.cgtDiscount) > 0) {
      warnings.push('The hold is one year. The 50% CGT discount generally needs more than 12 months. This estimate still uses the discount percentage you entered.');
    }

    let balance = loan;
    let monthsLeft = Math.round(loanTermYears * 12);
    let div43Left = Math.max(0, num(input.div43Cost));
    const div43Base = div43Left;
    let div40Left = Math.max(0, num(input.div40Cost));
    const div40Base = div40Left;
    const div40Life = num(input.div40Life);
    const rows = [];

    for (let year = 1; year <= years; year++) {
      const weekly = num(input.weeklyRent) * growthFactor(rentGrowth, year - 1);
      const rent = weekly * (52 - vacancy);
      const expenses = growthFactor(expenseGrowth, year - 1);
      const pm = rent * num(input.pmRate);
      const lettingWeeks = Math.max(0, num(input.lettingWeeks));
      const letting = input.lettingEveryYear || year === 1 ? weekly * lettingWeeks : 0;
      const maintenance = num(input.maintenance) * expenses;
      const insurance = num(input.insurance) * expenses;
      const rates = num(input.rates) * expenses;
      const water = num(input.water) * expenses;
      const strata = num(input.strata) * expenses;
      const landTax = num(input.landTax) * expenses;
      const otherAnnual = num(input.otherAnnual) * expenses;
      const opex = pm + letting + maintenance + insurance + rates + water + strata + landTax + otherAnnual;

      let interest = 0;
      let principal = 0;
      if (loanType === 'pi') {
        const step = amortiseYear(balance, input.annualInterestRate, monthsLeft);
        interest = step.interest;
        principal = step.principal;
        balance = step.balance;
        monthsLeft = step.monthsLeft;
      } else {
        interest = balance * num(input.annualInterestRate);
      }

      const div43 = Math.min(div43Left, Math.max(0, div43Base * num(input.div43Rate)));
      div43Left -= div43;
      let div40 = 0;
      if (div40Life > 0 && div40Left > 0) {
        div40 = input.div40Method === 'dv'
          ? Math.min(div40Left, div40Left * 2 / div40Life)
          : Math.min(div40Left, div40Base / div40Life);
        div40Left -= div40;
      }

      const deductions = opex + interest + div43 + div40;
      const rentalResult = rent - deductions;
      const cashBefore = rent - opex - interest - principal;
      rows.push({
        year,
        weekly,
        rent,
        opex,
        pm,
        letting,
        maintenance,
        insurance,
        rates,
        water,
        strata,
        landTax,
        otherAnnual,
        interest,
        principal,
        div43,
        div40,
        deductions,
        rentalResult,
        loss: Math.max(0, -rentalResult),
        profit: Math.max(0, rentalResult),
        cashBefore,
        balance,
        propertyValue: price * growthFactor(capitalGrowth, year)
      });
    }

    let unusedSomewhere = false;
    rows.forEach(row => {
      const effect = rentalTaxEffect(row.rentalResult, input);
      row.taxSaving = effect.saving;
      row.taxOnProfit = effect.taxOnProfit;
      row.unusedLoss = effect.unused;
      if (effect.unused > 0.5) unusedSomewhere = true;
      row.cashAfterWith = row.cashBefore + effect.saving - effect.taxOnProfit;
      row.cashAfterWithout = row.cashBefore - effect.taxOnProfit;
    });
    if (unusedSomewhere && input.taxMode !== 'direct') {
      warnings.push('In at least one year the rental loss is larger than the other income. Taxable income is taken down to zero, and the unused loss is not carried forward.');
    }

    const finalRow = rows[rows.length - 1];
    const sale = price * growthFactor(capitalGrowth, years);
    const selling = sale * num(input.sellRate) + num(input.sellFixed);
    const depreciationClaimed = sum(rows, row => row.div43 + row.div40);
    const costBase = price + num(input.stampDuty) + num(input.purchaseCosts) - depreciationClaimed;
    const gain = sale - selling - costBase;
    const discount = clamp(num(input.cgtDiscount), 0, 1);
    const discountedGain = gain > 0 ? gain * (1 - discount) : 0;
    const other = Math.max(0, num(input.otherIncome));
    const baseWith = input.taxMode === 'direct' ? 0 : Math.max(0, other + finalRow.rentalResult);
    const baseWithout = input.taxMode === 'direct' ? 0 : Math.max(0, other + finalRow.profit);
    const cgtWith = capitalGainsTax(discountedGain, baseWith, input);
    const cgtWithout = input.taxMode === 'direct' ? cgtWith : capitalGainsTax(discountedGain, baseWithout, input);
    const cashInvested = deposit + num(input.stampDuty) + num(input.purchaseCosts);
    const loanEnd = finalRow.balance;
    const proceedsWith = sale - selling - loanEnd - cgtWith;
    const proceedsWithout = sale - selling - loanEnd - cgtWithout;
    const cumulativeWith = sum(rows, row => row.cashAfterWith);
    const cumulativeWithout = sum(rows, row => row.cashAfterWithout);
    const totalWith = cumulativeWith + proceedsWith - cashInvested;
    const totalWithout = cumulativeWithout + proceedsWithout - cashInvested;
    const flows = sign => {
      const list = [-cashInvested];
      rows.forEach((row, index) => {
        const cash = sign === 'with' ? row.cashAfterWith : row.cashAfterWithout;
        list.push(cash + (index === rows.length - 1 ? (sign === 'with' ? proceedsWith : proceedsWithout) : 0));
      });
      return list;
    };
    const first = rows[0];
    const lossYears = rows.filter(row => row.loss > 0.5).length;

    return {
      warnings,
      price,
      years,
      deposit,
      loan,
      lvr,
      loanType,
      cashInvested,
      grossYield: price > 0 ? (num(input.weeklyRent) * 52) / price : null,
      netYield: price > 0 ? (first.rent - first.opex) / price : null,
      rows,
      sale,
      selling,
      costBase,
      gain,
      capitalLoss: gain < 0 ? -gain : 0,
      discountedGain,
      cgtWith,
      cgtWithout,
      loanEnd,
      proceedsWith,
      proceedsWithout,
      cumulativeWith,
      cumulativeWithout,
      totalWith,
      totalWithout,
      benefit: totalWith - totalWithout,
      taxSaved: sum(rows, row => row.taxSaving),
      lossYears,
      irrWith: cashInvested > 0 ? irr(flows('with')) : null,
      irrWithout: cashInvested > 0 ? irr(flows('without')) : null,
      simpleWith: cashInvested > 0 ? totalWith / cashInvested / years : null,
      simpleWithout: cashInvested > 0 ? totalWithout / cashInvested / years : null,
      yearOne: first,
      marginalRate: input.taxMode === 'direct' ? num(input.directRate) : totalTax(other + 1) - totalTax(other),
      otherIncome: other
    };
  }

  function calculate(form) {
    const model = normalise(form);
    const investor = projectInvestor(model.investor);
    const developerRaw = solveDeveloper(model.developer);
    const developer = presentDeveloper(developerRaw);
    return { investor, developer, developerRaw, model };
  }

  function normalise(form) {
    const price = Math.max(0, num(form.price));
    const lvrPct = clamp(num(form.lvrPct), 0, 100);
    const deposit = clamp(num(form.deposit), 0, price);
    const build = num(form.buildCost);
    const div43Cost = form.div43Linked ? build : num(form.div43Cost);
    const sale = form.saleLinked ? price : Math.max(0, num(form.salePrice));
    const duty = form.dutyManual ? Math.max(0, num(form.duty)) : roundDollar(nswTransferDuty(price));
    return {
      investor: {
        price,
        weeklyRent: num(form.weeklyRent),
        annualInterestRate: num(form.interestPct) / 100,
        deposit,
        loanType: form.loanType,
        loanTermYears: num(form.loanTerm),
        stampDuty: duty,
        purchaseCosts: num(form.purchaseCosts),
        vacancyWeeks: num(form.vacancyWeeks),
        pmRate: num(form.pmPct) / 100,
        lettingWeeks: num(form.lettingWeeks),
        lettingEveryYear: Boolean(form.lettingEveryYear),
        maintenance: num(form.maintenance),
        insurance: num(form.insurance),
        rates: num(form.rates),
        water: num(form.water),
        strata: num(form.strata),
        landTax: num(form.landTax),
        otherAnnual: num(form.otherAnnual),
        expenseGrowth: num(form.expenseGrowthPct) / 100,
        div43Cost,
        div43Rate: num(form.div43RatePct) / 100,
        div40Cost: num(form.div40Cost),
        div40Method: form.div40Method,
        div40Life: num(form.div40Life),
        taxMode: form.taxMode,
        otherIncome: num(form.otherIncome),
        directRate: num(form.directRatePct) / 100,
        capitalGrowth: num(form.capitalGrowthPct) / 100,
        rentGrowth: num(form.rentGrowthPct) / 100,
        holdYears: num(form.holdYears),
        sellRate: num(form.sellPct) / 100,
        sellFixed: num(form.sellFixed),
        cgtDiscount: num(form.cgtDiscountPct) / 100
      },
      developer: {
        sale,
        devSellRate: num(form.devSellPct) / 100,
        devSellFixed: num(form.devSellFixed),
        gstMode: form.gstMode,
        marginRate: num(form.marginPct) / 100,
        marginBasis: form.marginBasis,
        build,
        allowances: (form.allowances || []).map(line => ({ ...line, amount: num(line.amount) }))
      },
      duty
    };
  }

  function trimNumber(value) {
    return String(Math.round(num(value) * 10000) / 10000);
  }

  function money(value) {
    return new Intl.NumberFormat('en-AU', {
      style: 'currency',
      currency: 'AUD',
      maximumFractionDigits: 0
    }).format(roundDollar(value));
  }

  function moneyCents(value) {
    return new Intl.NumberFormat('en-AU', {
      style: 'currency',
      currency: 'AUD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(num(value));
  }

  function percent(value) {
    if (!Number.isFinite(value)) return '—';
    return new Intl.NumberFormat('en-AU', {
      style: 'percent',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(value);
  }

  function weeklyStory(annual) {
    const weekly = num(annual) / 52;
    if (weekly < -0.005) return { label: 'Weekly out-of-pocket', amount: moneyCents(-weekly) };
    if (weekly > 0.005) return { label: 'Weekly surplus', amount: moneyCents(weekly) };
    return { label: 'Weekly position', amount: moneyCents(0) };
  }

  function shortLabel(label) {
    const text = String(label || 'Allowance').trim() || 'Allowance';
    return text.length > 32 ? text.slice(0, 31) + '…' : text;
  }

  function boot() {
    const form = document.getElementById('estimate');
    if (!form) return;
    const state = defaultState();
    const allowanceHost = document.getElementById('allowance-lines');
    const warnings = document.getElementById('warnings');
    const chart = document.getElementById('waterfall-chart');
    const yearBody = document.getElementById('year-body');

    const fields = {
      price: 'price',
      'weekly-rent': 'weeklyRent',
      'interest-rate': 'interestPct',
      deposit: 'deposit',
      lvr: 'lvrPct',
      'loan-term': 'loanTerm',
      duty: 'duty',
      'purchase-costs': 'purchaseCosts',
      vacancy: 'vacancyWeeks',
      'pm-fee': 'pmPct',
      'letting-weeks': 'lettingWeeks',
      maintenance: 'maintenance',
      insurance: 'insurance',
      rates: 'rates',
      water: 'water',
      strata: 'strata',
      'land-tax': 'landTax',
      'other-annual': 'otherAnnual',
      'expense-growth': 'expenseGrowthPct',
      'div43-cost': 'div43Cost',
      'div43-rate': 'div43RatePct',
      'div40-cost': 'div40Cost',
      'div40-life': 'div40Life',
      'other-income': 'otherIncome',
      'direct-rate': 'directRatePct',
      'capital-growth': 'capitalGrowthPct',
      'rent-growth': 'rentGrowthPct',
      'hold-years': 'holdYears',
      'sell-pct': 'sellPct',
      'sell-fixed': 'sellFixed',
      'cgt-discount': 'cgtDiscountPct',
      'sale-price': 'salePrice',
      'dev-sell-pct': 'devSellPct',
      'dev-sell-fixed': 'devSellFixed',
      'margin-rate': 'marginPct',
      'build-cost': 'buildCost'
    };

    Object.entries(fields).forEach(([id, key]) => {
      const input = document.getElementById(id);
      input.addEventListener('input', () => {
        state[key] = num(input.value);
        if (key === 'duty') state.dutyManual = true;
        if (key === 'deposit') state.lvrPct = state.price > 0 ? (state.price - state.deposit) / state.price * 100 : 0;
        if (key === 'lvrPct' || key === 'price') {
          const lvr = clamp(state.lvrPct, 0, 100);
          state.lvrPct = lvr;
          state.deposit = Math.round(Math.max(0, state.price) * (1 - lvr / 100));
        }
        if (key === 'price' || key === 'buildCost' || key === 'deposit' || key === 'lvrPct') syncLinked(state);
        reflect(state);
        render();
      });
    });

    document.getElementById('loan-type').addEventListener('change', event => {
      state.loanType = event.target.value;
      render();
    });
    document.getElementById('div40-method').addEventListener('change', event => {
      state.div40Method = event.target.value;
      render();
    });
    document.getElementById('gst-mode').addEventListener('change', event => {
      state.gstMode = event.target.value;
      render();
    });
    document.getElementById('margin-basis').addEventListener('change', event => {
      state.marginBasis = event.target.value;
      render();
    });
    document.getElementById('letting-annual').addEventListener('change', event => {
      state.lettingEveryYear = event.target.checked;
      render();
    });
    document.querySelectorAll('input[name="tax-mode"]').forEach(input => {
      input.addEventListener('change', () => {
        if (input.checked) state.taxMode = input.value;
        reflect(state);
        render();
      });
    });
    document.getElementById('sale-link').addEventListener('change', event => {
      state.saleLinked = event.target.checked;
      if (state.saleLinked) state.salePrice = state.price;
      reflect(state);
      render();
    });
    document.getElementById('div43-link').addEventListener('change', event => {
      state.div43Linked = event.target.checked;
      if (state.div43Linked) state.div43Cost = state.buildCost;
      reflect(state);
      render();
    });
    document.getElementById('duty-reset').addEventListener('click', () => {
      state.dutyManual = false;
      syncLinked(state);
      reflect(state);
      render();
    });
    document.getElementById('add-allowance').addEventListener('click', () => {
      state.allowances.push({ id: 'a' + Math.random().toString(36).slice(2, 8), label: 'Allowance', amount: 0 });
      paintAllowances(state, allowanceHost, render);
      const inputs = allowanceHost.querySelectorAll('input[type="text"]');
      const newest = inputs[inputs.length - 1];
      if (newest) newest.focus();
      render();
    });
    document.querySelectorAll('[data-reset]').forEach(button => {
      button.addEventListener('click', () => {
        const fresh = defaultState();
        Object.keys(state).forEach(key => delete state[key]);
        Object.assign(state, fresh);
        paintAllowances(state, allowanceHost, render);
        reflect(state);
        render();
        document.getElementById('investor').scrollIntoView();
      });
    });
    form.addEventListener('submit', event => event.preventDefault());

    paintAllowances(state, allowanceHost, render);
    reflect(state);
    render();

    function render() {
      const result = calculate(state);
      paintInvestor(result.investor, result.model.duty, state);
      paintDeveloper(result.developer);
      paintWarnings(result);
      paintYears(result.investor);
    }

    function paintWarnings(result) {
      const list = result.investor.warnings.slice();
      if (result.developer && result.developer.error) list.push(result.developer.error);
      warnings.replaceChildren();
      list.forEach(message => {
        const item = document.createElement('p');
        item.textContent = message;
        warnings.appendChild(item);
      });
    }

    function paintYears(investor) {
      const fragment = document.createDocumentFragment();
      investor.rows.forEach(row => {
        fragment.appendChild(yearRow(row));
      });
      const total = document.createElement('tr');
      total.className = 'year-total';
      total.append(
        cell('Total', 'th'),
        cell(money(sum(investor.rows, row => row.rent))),
        cell(money(sum(investor.rows, row => row.opex))),
        cell(money(sum(investor.rows, row => row.interest))),
        cell(money(sum(investor.rows, row => row.principal))),
        cell(money(sum(investor.rows, row => row.div43))),
        cell(money(sum(investor.rows, row => row.div40))),
        cell(money(sum(investor.rows, row => row.loss))),
        cell(money(sum(investor.rows, row => row.taxSaving)), 'td', 'is-pos'),
        cell(money(sum(investor.rows, row => row.taxOnProfit))),
        cell(money(sum(investor.rows, row => row.cashBefore)), 'td', investor.cumulativeWith < 0 ? 'is-neg' : ''),
        cell(money(investor.cumulativeWith), 'td', investor.cumulativeWith < 0 ? 'is-neg' : 'is-pos'),
        cell(money(investor.cumulativeWithout), 'td', investor.cumulativeWithout < 0 ? 'is-neg' : ''),
        cell(''),
        cell('')
      );
      fragment.appendChild(total);
      yearBody.replaceChildren(fragment);
      text('table-caption', 'Year by year for a ' + investor.years + '-year hold. CGT is not in these columns. It is taken off the sale proceeds in the total return.');
    }

    function paintDeveloper(developer) {
      if (!developer || developer.error) {
        text('land-kicker', 'Land residual');
        text('land-value', '—');
        text('land-caption', developer && developer.error ? developer.error : 'The residual could not be solved.');
        chart.replaceChildren();
        return;
      }
      const shortfall = developer.land < 0;
      text('land-kicker', shortfall ? 'Shortfall' : 'Supportable land value');
      text('land-value', money(developer.land));
      document.getElementById('land-value').classList.toggle('is-short', shortfall);
      text('land-caption', shortfall
        ? 'On these inputs the sale price does not cover the other amounts. Lower a cost, raise the price, or reduce the margin.'
        : 'What is left of the sale price after selling costs, GST, developer margin, the build and the allowances.');
      text('land-share', developer.sale > 0 ? percent(developer.land / developer.sale) + ' of the sale price' : '—');
      text('land-line-label', shortfall ? 'Shortfall' : 'Supportable land value');
      text('land-line-amount', money(developer.land));
      text('land-line-share', developer.sale > 0 ? percent(developer.land / developer.sale) : '—');
      text('margin-label', developer.marginLabel);
      text('gst-label', developer.gstLabel);
      document.getElementById('land-card').classList.toggle('is-shortfall', shortfall);
      text('gst-note', developer.gstNote || gstBlurb(state.gstMode));
      text('margin-note', marginBlurb(state));
      developer.lines.forEach(line => {
        const amountNode = document.querySelector('[data-amount="' + safeId(line.id) + '"]');
        const share = document.querySelector('[data-share="' + safeId(line.id) + '"]');
        const left = document.querySelector('[data-remaining="' + safeId(line.id) + '"]');
        if (amountNode) amountNode.textContent = money(line.amount);
        if (share) share.textContent = line.share == null ? '—' : percent(line.share);
        if (left) left.textContent = money(line.remaining);
      });
      text('sale-amount', money(developer.sale));
      text('sale-remaining', money(developer.sale));
      text('sale-share', developer.sale > 0 ? '100%' : '—');
      paintChart(developer);
    }

    function paintChart(developer) {
      chart.replaceChildren();
      const steps = [{ label: 'Sale price', start: 0, end: developer.sale, kind: 'wf-sale', display: developer.sale }];
      let cursor = developer.sale;
      developer.lines.forEach(line => {
        const next = cursor - line.amount;
        steps.push({ label: shortLabel(line.label), start: cursor, end: next, kind: 'wf-drop', display: line.amount });
        cursor = next;
      });
      steps.push({
        label: developer.land < 0 ? 'Shortfall' : 'Land value',
        start: Math.min(0, developer.land),
        end: Math.max(0, developer.land),
        kind: developer.land < 0 ? 'wf-shortfall' : 'wf-land',
        display: developer.land
      });
      const values = steps.flatMap(step => [step.start, step.end, 0]);
      let min = Math.min.apply(null, values);
      let max = Math.max.apply(null, values);
      if (max === min) max = min + 1;
      const span = (max - min) || 1;
      steps.forEach(step => {
        const row = document.createElement('div');
        row.className = 'chart-row';
        const name = document.createElement('span');
        name.className = 'chart-name';
        name.textContent = step.label;
        const value = document.createElement('span');
        value.className = 'chart-val';
        if (step.kind === 'wf-drop' && step.display > 0) value.textContent = '−' + money(step.display).replace('-', '');
        else if (step.kind === 'wf-drop' && step.display < 0) value.textContent = '+' + money(-step.display).replace('-', '');
        else value.textContent = money(step.display);
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 100 20');
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.setAttribute('class', 'chart-svg');
        svg.setAttribute('aria-hidden', 'true');
        const x1 = ((Math.min(step.start, step.end) - min) / span) * 100;
        const x2 = ((Math.max(step.start, step.end) - min) / span) * 100;
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('x', String(x1));
        rect.setAttribute('y', '3');
        const barWidth = step.kind === 'wf-drop' && step.display === 0 ? 0 : Math.max(0.6, x2 - x1);
        rect.setAttribute('width', String(barWidth));
        rect.setAttribute('height', '14');
        rect.setAttribute('class', step.kind);
        const zero = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        const zeroX = ((0 - min) / span) * 100;
        zero.setAttribute('x1', String(zeroX));
        zero.setAttribute('x2', String(zeroX));
        zero.setAttribute('y1', '0');
        zero.setAttribute('y2', '20');
        zero.setAttribute('class', 'wf-zero');
        svg.append(zero, rect);
        row.append(name, value, svg);
        chart.appendChild(row);
      });
    }
  }

  function defaultState() {
    return {
      ...DEFAULT_FORM,
      allowances: DEFAULT_ALLOWANCES.map(line => ({ ...line }))
    };
  }

  function syncLinked(state) {
    if (!state.dutyManual) state.duty = roundDollar(nswTransferDuty(Math.max(0, state.price)));
    if (state.saleLinked) state.salePrice = state.price;
    if (state.div43Linked) state.div43Cost = state.buildCost;
  }

  function reflect(state) {
    const writing = document.activeElement;
    setIdle('price', state.price, writing);
    setIdle('weekly-rent', state.weeklyRent, writing);
    setIdle('interest-rate', state.interestPct, writing);
    setIdle('deposit', state.deposit, writing);
    setIdle('lvr', Math.round(state.lvrPct * 100) / 100, writing);
    setIdle('loan-term', state.loanTerm, writing);
    setIdle('duty', state.duty, writing);
    setIdle('purchase-costs', state.purchaseCosts, writing);
    setIdle('vacancy', state.vacancyWeeks, writing);
    setIdle('pm-fee', state.pmPct, writing);
    setIdle('letting-weeks', state.lettingWeeks, writing);
    setIdle('maintenance', state.maintenance, writing);
    setIdle('insurance', state.insurance, writing);
    setIdle('rates', state.rates, writing);
    setIdle('water', state.water, writing);
    setIdle('strata', state.strata, writing);
    setIdle('land-tax', state.landTax, writing);
    setIdle('other-annual', state.otherAnnual, writing);
    setIdle('expense-growth', state.expenseGrowthPct, writing);
    setIdle('div43-cost', state.div43Cost, writing);
    setIdle('div43-rate', state.div43RatePct, writing);
    setIdle('div40-cost', state.div40Cost, writing);
    setIdle('div40-life', state.div40Life, writing);
    setIdle('other-income', state.otherIncome, writing);
    setIdle('direct-rate', state.directRatePct, writing);
    setIdle('capital-growth', state.capitalGrowthPct, writing);
    setIdle('rent-growth', state.rentGrowthPct, writing);
    setIdle('hold-years', state.holdYears, writing);
    setIdle('sell-pct', state.sellPct, writing);
    setIdle('sell-fixed', state.sellFixed, writing);
    setIdle('cgt-discount', state.cgtDiscountPct, writing);
    setIdle('sale-price', state.salePrice, writing);
    setIdle('dev-sell-pct', state.devSellPct, writing);
    setIdle('dev-sell-fixed', state.devSellFixed, writing);
    setIdle('margin-rate', state.marginPct, writing);
    setIdle('build-cost', state.buildCost, writing);
    document.getElementById('loan-type').value = state.loanType;
    document.getElementById('div40-method').value = state.div40Method;
    document.getElementById('gst-mode').value = state.gstMode;
    document.getElementById('margin-basis').value = state.marginBasis;
    document.getElementById('letting-annual').checked = state.lettingEveryYear;
    document.getElementById('sale-link').checked = state.saleLinked;
    document.getElementById('div43-link').checked = state.div43Linked;
    document.querySelectorAll('input[name="tax-mode"]').forEach(input => {
      input.checked = input.value === state.taxMode;
    });
    lock('sale-price', state.saleLinked);
    lock('div43-cost', state.div43Linked);
    const brackets = state.taxMode === 'brackets';
    lock('other-income', !brackets);
    lock('direct-rate', brackets);
    document.getElementById('brackets-fields').classList.toggle('is-off', !brackets);
    document.getElementById('direct-fields').classList.toggle('is-off', brackets);
    const estimate = roundDollar(nswTransferDuty(Math.max(0, state.price)));
    text('duty-hint', state.dutyManual
      ? 'Using your figure, not the NSW 2026–27 estimate of ' + money(estimate) + '.'
      : 'NSW 2026–27 general transfer duty for this price, before any first-home concession or foreign surcharge.');
    document.getElementById('duty-reset').hidden = !state.dutyManual;
  }

  function paintAllowances(state, host, render) {
    host.replaceChildren();
    state.allowances.forEach(line => host.appendChild(allowanceRow(state, line, render)));
  }

  function allowanceRow(state, line, render) {
    const row = document.createElement('div');
    row.className = 'wf-line';
    const nameLabel = document.createElement('label');
    nameLabel.className = 'stack';
    const caption = document.createElement('span');
    caption.textContent = 'Allowance';
    const name = document.createElement('input');
    name.type = 'text';
    name.value = line.label;
    name.maxLength = 80;
    name.autocomplete = 'off';
    name.setAttribute('aria-label', 'Allowance name');
    name.addEventListener('input', () => {
      line.label = name.value;
      render();
    });
    nameLabel.append(caption, name);
    const amountLabel = document.createElement('label');
    amountLabel.className = 'stack';
    const amountCaption = document.createElement('span');
    amountCaption.textContent = 'Amount';
    const amount = document.createElement('input');
    amount.type = 'number';
    amount.step = '1';
    amount.inputMode = 'decimal';
    amount.value = String(line.amount);
    amount.setAttribute('aria-label', 'Amount for ' + (line.label || 'allowance'));
    amount.addEventListener('input', () => {
      line.amount = num(amount.value);
      amount.setAttribute('aria-label', 'Amount for ' + (line.label || 'allowance'));
      render();
    });
    amountLabel.append(amountCaption, amount);
    const share = document.createElement('span');
    share.className = 'wf-meta';
    share.dataset.share = line.id;
    const remaining = document.createElement('span');
    remaining.className = 'wf-meta';
    remaining.dataset.remaining = line.id;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'text-button';
    remove.textContent = 'Remove';
    remove.addEventListener('click', () => {
      state.allowances = state.allowances.filter(item => item.id !== line.id);
      row.remove();
      render();
    });
    row.append(nameLabel, amountLabel, share, remaining, remove);
    return row;
  }

  function paintInvestor(investor, duty, state) {
    const withStory = weeklyStory(investor.yearOne.cashAfterWith);
    const withoutStory = weeklyStory(investor.yearOne.cashAfterWithout);
    text('y1-week-with-label', withStory.label + ' with the tax benefit');
    text('y1-week-with', withStory.amount);
    text('y1-week-without-label', withoutStory.label + ' without the tax benefit');
    text('y1-week-without', withoutStory.amount);
    const loss = investor.yearOne.loss > 0.5;
    text('y1-loss-label', loss ? 'Year-1 net rental loss' : 'Year-1 taxable rental profit');
    text('y1-loss', money(loss ? investor.yearOne.loss : investor.yearOne.profit));
    text('y1-saving-label', loss ? 'Tax saving from that loss' : 'Tax on that rental profit');
    text('y1-saving', money(loss ? investor.yearOne.taxSaving : investor.yearOne.taxOnProfit));
    const equivalent = investor.yearOne.loss > 0.5 ? investor.yearOne.taxSaving / investor.yearOne.loss : investor.marginalRate;
    text('y1-rate-note', state.taxMode === 'brackets'
      ? 'Equivalent rate on this year-1 result: ' + percent(equivalent) + '. Marginal rate at ' + money(investor.otherIncome) + ' of other income: ' + percent(investor.marginalRate) + '. 2026–27 resident brackets plus Medicare levy. Estimate only, not tax advice.'
      : 'Direct rate ' + percent(state.directRatePct / 100) + ' applied to the rental result and, later, to the discounted capital gain. Estimate only, not tax advice.');
    text('loss-years', 'Rental loss in ' + investor.lossYears + ' of ' + investor.years + ' years. Tax saved from those losses: ' + money(investor.taxSaved) + '. That saving is included in the total return on the left, and left out of the column beside it.');
    text('gross-yield', percent(investor.grossYield));
    text('net-yield', percent(investor.netYield));
    text('cf-before', money(investor.yearOne.cashBefore));
    text('cf-with', money(investor.yearOne.cashAfterWith));
    text('cf-without', money(investor.yearOne.cashAfterWithout));
    text('y1-rent', money(investor.yearOne.rent));
    text('y1-opex', money(investor.yearOne.opex));
    text('y1-interest', money(investor.yearOne.interest));
    text('y1-principal', money(investor.yearOne.principal));
    text('y1-div43', money(investor.yearOne.div43));
    text('y1-div40', money(investor.yearOne.div40));
    text('finance-sentence', 'Deposit ' + money(investor.deposit) + ' (' + percent(investor.price > 0 ? investor.deposit / investor.price : 0) + ' of the price). Borrowing ' + money(investor.loan) + ' at an LVR of ' + percent(investor.lvr) + ', ' + (investor.loanType === 'pi' ? 'principal and interest' : 'interest only') + '.');
    text('hold-label', 'Over ' + investor.years + (investor.years === 1 ? ' year' : ' years'));
    text('cash-invested', money(investor.cashInvested));
    text('cash-invested-split', money(investor.deposit) + ' deposit + ' + money(duty) + ' stamp duty + ' + money(state.purchaseCosts) + ' other purchase costs');
    text('cum-with', money(investor.cumulativeWith));
    text('cum-without', money(investor.cumulativeWithout));
    text('sale-end', money(investor.sale));
    text('sale-end-mirror', money(investor.sale));
    text('selling-end', money(investor.selling));
    text('selling-end-mirror', money(investor.selling));
    text('cgt-with', money(investor.cgtWith));
    text('cgt-without', money(investor.cgtWithout));
    text('gain-note', investor.gain < 0
      ? 'Estimated capital loss ' + money(investor.capitalLoss) + '. It is shown only. It is not offset against other capital gains.'
      : 'Capital gain before discount ' + money(investor.gain) + '. Discounted gain ' + money(investor.discountedGain) + '. Cost base ' + money(investor.costBase) + ' after depreciation claimed.');
    text('loan-end', money(investor.loanEnd));
    text('loan-end-mirror', money(investor.loanEnd));
    text('proceeds-with', money(investor.proceedsWith));
    text('proceeds-without', money(investor.proceedsWithout));
    text('total-with', money(investor.totalWith));
    text('total-without', money(investor.totalWithout));
    text('benefit-total', money(investor.benefit));
    text('irr-with', rateOrGap(investor.irrWith, investor.cashInvested));
    text('irr-without', rateOrGap(investor.irrWithout, investor.cashInvested));
    text('simple-with', investor.simpleWith == null ? '—' : percent(investor.simpleWith));
    text('simple-without', investor.simpleWithout == null ? '—' : percent(investor.simpleWithout));
  }

  function rateOrGap(rate, cashInvested) {
    if (cashInvested <= 0) return 'No cash invested';
    if (rate == null) return 'Not solved';
    return percent(rate);
  }

  function gstBlurb(mode) {
    if (mode === 'none') return 'No GST is taken off this sale.';
    if (mode === 'full') return 'Full GST is one-eleventh of the sale price.';
    return 'Margin-scheme GST is one-eleventh of the sale price minus the residual land value.';
  }

  function marginBlurb(state) {
    if (state.marginBasis === 'revenue') {
      return 'This margin is ' + trimNumber(state.marginPct) + '% of the sale price. GST is taken out of the price and is not part of the margin.';
    }
    return 'This margin is ' + trimNumber(state.marginPct) + '% of cost: land + build + allowances + selling costs. GST is not in that cost.';
  }

  function yearRow(row) {
    const tr = document.createElement('tr');
    tr.append(
      cell(String(row.year), 'th'),
      cell(money(row.rent)),
      cell(money(row.opex)),
      cell(money(row.interest)),
      cell(money(row.principal)),
        cell(money(row.div43)),
        cell(money(row.div40)),
        cell(money(row.loss)),
      cell(money(row.taxSaving), 'td', row.taxSaving > 0.5 ? 'is-pos' : ''),
      cell(money(row.taxOnProfit)),
      cell(money(row.cashBefore), 'td', row.cashBefore < -0.5 ? 'is-neg' : ''),
      cell(money(row.cashAfterWith), 'td', row.cashAfterWith < -0.5 ? 'is-neg' : 'is-pos'),
      cell(money(row.cashAfterWithout), 'td', row.cashAfterWithout < -0.5 ? 'is-neg' : ''),
      cell(moneyCents(row.cashAfterWith / 52), 'td', row.cashAfterWith < -0.5 ? 'is-neg' : ''),
      cell(moneyCents(row.cashAfterWithout / 52), 'td', row.cashAfterWithout < -0.5 ? 'is-neg' : '')
    );
    return tr;
  }

  function cell(value, tag, className) {
    const node = document.createElement(tag || 'td');
    if (tag === 'th') node.scope = 'row';
    if (className) node.className = className;
    node.textContent = value;
    return node;
  }

  function safeId(value) {
    const id = String(value || '');
    return /^[A-Za-z0-9_-]+$/.test(id) ? id : '';
  }

  function text(id, value) {
    const node = document.getElementById(id);
    if (node) node.textContent = value;
  }

  function setIdle(id, value, writing) {
    const input = document.getElementById(id);
    if (!input || input === writing) return;
    input.value = trimNumber(value);
  }

  function lock(id, locked) {
    const input = document.getElementById(id);
    input.readOnly = locked;
    input.classList.toggle('is-locked', locked);
    input.setAttribute('aria-readonly', locked ? 'true' : 'false');
  }

  return {
    DEFAULT_FORM,
    DEFAULT_ALLOWANCES,
    boot,
    calculate,
    nswTransferDuty,
    incomeTax,
    medicareLevy,
    totalTax,
    amortiseYear,
    irr,
    solveDeveloper,
    presentDeveloper,
    roundDollar
  };
});
