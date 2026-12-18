
(function(){
  "use strict";
  var brl = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
  var num2 = new Intl.NumberFormat("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});

  function $(id){ return document.getElementById(id); }
  var fields = {
    initial: $("initial"), percent: $("percent"), cdi: $("cdi"),
    months: $("months"), monthly: $("monthly")
  };
  var ranges = {
    initial: $("initialRange"), percent: $("percentRange"), cdi: $("cdiRange"),
    months: $("monthsRange"), monthly: $("monthlyRange")
  };

  // Aceita "5.000,00", "5000,50", "5000.50" e "5000"
  function parseBR(str){
    if(str == null) return 0;
    var s = String(str).replace(/[R$\s%]/g,"").trim();
    if(!s) return 0;
    if(s.indexOf(",") !== -1){
      s = s.replace(/\./g,"").replace(",",".");
    } else if(/^-?\d{1,3}(\.\d{3})+$/.test(s)){
      s = s.replace(/\./g,"");
    }
    var v = parseFloat(s);
    return isFinite(v) ? v : 0;
  }
  function clamp(v,min,max){ return Math.min(max,Math.max(min,v)); }

  function readInputs(){
    return {
      initial: clamp(parseBR(fields.initial.value),0,1e12),
      percent: clamp(parseBR(fields.percent.value),0,1000),
      cdi: clamp(parseBR(fields.cdi.value),0,200),
      months: clamp(Math.round(parseBR(fields.months.value)),1,600),
      monthly: clamp(parseBR(fields.monthly.value),0,1e12)
    };
  }

  function irRateForDays(days){
    if(days <= 180) return 22.5;
    if(days <= 360) return 20;
    if(days <= 720) return 17.5;
    return 15;
  }
  function approxDays(months){ return Math.round(months * 365 / 12); }

  // Juros compostos com taxa mensal equivalente; aporte no fim de cada mês.
  function simulate(initial, monthly, months, annualRate){
    var monthlyRate = Math.pow(1 + annualRate, 1/12) - 1;
    var balance = initial;
    for(var i = 0; i < months; i++){
      balance = balance * (1 + monthlyRate) + monthly;
    }
    var invested = initial + monthly * months;
    var gross = balance - invested;
    var days = approxDays(months);
    var irRate = irRateForDays(days);
    var ir = Math.max(gross,0) * irRate / 100;
    var net = gross - ir;
    return {
      monthlyRate: monthlyRate, invested: invested, grossBalance: balance,
      gross: gross, days: days, irRate: irRate, ir: ir,
      net: net, netTotal: invested + net
    };
  }

  function fmtPct(v, digits){
    return new Intl.NumberFormat("pt-BR",{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(v) + "%";
  }
  function termLabel(m){
    if(m === 12) return "12 meses (1 ano)";
    if(m === 24) return "24 meses (2 anos)";
    return m + (m === 1 ? " mês" : " meses");
  }

  function paintRange(range){
    var min = parseFloat(range.min), max = parseFloat(range.max), val = parseFloat(range.value);
    var pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    range.style.setProperty("--fill", pct + "%");
  }
  function syncRanges(inp){
    Object.keys(ranges).forEach(function(key){
      var r = ranges[key];
      r.value = clamp(inp[key], parseFloat(r.min), parseFloat(r.max));
      paintRange(r);
    });
  }
  function syncChips(inp){
    document.querySelectorAll("[data-percent]").forEach(function(chip){
      chip.setAttribute("aria-pressed", Math.abs(parseFloat(chip.dataset.percent) - inp.percent) < 0.001 ? "true" : "false");
    });
    document.querySelectorAll("[data-months]").forEach(function(chip){
      chip.setAttribute("aria-pressed", parseInt(chip.dataset.months,10) === inp.months ? "true" : "false");
    });
  }

  function render(){
    var inp = readInputs();
    var annualRate = (inp.cdi / 100) * (inp.percent / 100);
    var r = simulate(inp.initial, inp.monthly, inp.months, annualRate);

    $("netTotal").textContent = brl.format(r.netTotal);
    $("netSummary").innerHTML =
      "Em <strong>" + termLabel(inp.months) + "</strong> você ganha <strong>" +
      brl.format(r.net) + "</strong> líquidos, já descontado o IR.";
    var totalForBar = Math.max(r.netTotal, 0.0001);
    var invPct = clamp((r.invested / totalForBar) * 100, 0, 100);
    $("barInvested").style.width = invPct + "%";
    $("barYield").style.width = (100 - invPct) + "%";

    $("invested").textContent = brl.format(r.invested);
    $("investedDetail").textContent = inp.monthly > 0
      ? brl.format(inp.initial) + " iniciais + " + inp.months + " × " + brl.format(inp.monthly)
      : "valor inicial, sem aportes";
    $("grossYield").textContent = brl.format(r.gross);
    $("irDetail").textContent =
      "alíquota de " + fmtPct(r.irRate, r.irRate % 1 ? 1 : 0) +
      " · prazo de ≈ " + r.days.toLocaleString("pt-BR") + " dias";
    $("irValue").textContent = "− " + brl.format(r.ir);
    $("netYield").textContent = brl.format(r.net);
    $("netPerMonth").textContent = brl.format(r.net / inp.months) + "/mês";
    $("annualRate").textContent = fmtPct(annualRate * 100, 2) + " a.a.";
    $("monthlyRate").textContent = fmtPct(r.monthlyRate * 100, 4) + " a.m.";

    // Comparação: mesmo valor inicial, sem aportes
    $("compareBase").textContent =
      "Base: " + brl.format(inp.initial) + " a " + fmtPct(inp.percent, 2) + " do CDI";
    var table = $("compareTable");
    table.querySelectorAll(".t-row:not(.head)").forEach(function(row){ row.remove(); });
    [1,3,6,12,24].forEach(function(m){
      var c = simulate(inp.initial, 0, m, annualRate);
      var row = document.createElement("div");
      row.className = "t-row" + (m === inp.months ? " active" : "");
      row.innerHTML =
        '<span class="term">' + termLabel(m) +
          '<small>≈ ' + c.days.toLocaleString("pt-BR") + ' dias · IR de ' +
          fmtPct(c.irRate, c.irRate % 1 ? 1 : 0) + '</small></span>' +
        '<span class="num yield" data-label="Rendimento líquido">+ ' + brl.format(c.net) + '</span>' +
        '<span class="num" data-label="Total líquido">' + brl.format(c.netTotal) + '</span>';
      table.appendChild(row);
    });

    // Faixa de IR ativa
    document.querySelectorAll(".bracket").forEach(function(b){
      b.classList.toggle("active", parseFloat(b.dataset.rate) === r.irRate);
    });

    syncRanges(inp);
    syncChips(inp);
  }

  // Digitação recalcula na hora; ao sair do campo, formata em pt-BR.
  var formatters = {
    initial: function(v){ return num2.format(v); },
    monthly: function(v){ return num2.format(v); },
    percent: function(v){ return num2.format(v); },
    cdi: function(v){ return num2.format(v); },
    months: function(v){ return String(Math.round(v)); }
  };
  Object.keys(fields).forEach(function(key){
    fields[key].addEventListener("input", render);
    fields[key].addEventListener("blur", function(){
      var inp = readInputs();
      fields[key].value = formatters[key](inp[key]);
      render();
    });
    fields[key].addEventListener("focus", function(){ fields[key].select(); });
  });

  Object.keys(ranges).forEach(function(key){
    ranges[key].addEventListener("input", function(){
      var v = parseFloat(ranges[key].value);
      fields[key].value = formatters[key](v);
      render();
    });
  });

  document.querySelectorAll("[data-percent]").forEach(function(chip){
    chip.addEventListener("click", function(){
      fields.percent.value = num2.format(parseFloat(chip.dataset.percent));
      render();
    });
  });
  document.querySelectorAll("[data-months]").forEach(function(chip){
    chip.addEventListener("click", function(){
      fields.months.value = chip.dataset.months;
      render();
    });
  });

  render();
})();
