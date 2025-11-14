(async () => {
    const fs = require('fs');
    const https = require('https');
    const express = require("express");
    const axios = require('axios');
    const path = require('path');
    require("dotenv-safe").config({ path: __dirname + '/.env' });
    let app = express();
    const port = process.env.PORT;
    const bodyParser = require('body-parser');
    const { exec } = require("child_process");

    app.use(bodyParser.json({ limit: '50mb' }));
    app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));
    var cors = require('cors');
    app.use(cors({ origin: '*' }));

    const endpoints = require('./endpoints');
    app = endpoints(app);

    // Token de autorização para a API da Helena
    const HELENA_API_KEY = 'pn_NcGFX7Liy1MaM45Ft1HMJ3tXfETKSM03WJ3qagKV3c';

    // Rota para listar TODOS os competidores (usada pelo index.html)
    app.get('/api/competitors', async (req, res) => {
      try {
        const { textFilter = '' } = req.query;
        let allCompetitors = [];

        // Primeira requisição para obter o total de páginas
        const firstOptions = {
          method: 'POST',
          url: 'https://api.helena.run/core/v1/contact/filter',
          headers: {
            accept: 'application/json',
            'Content-Type': 'application/*+json',
            Authorization: HELENA_API_KEY,
          },
          data: {
            textFilter: textFilter,
            includeDetails: ['CustomFields'],
            pageNumber: 1,
            pageSize: 100, // ou o tamanho que preferir
          },
        };

        const firstResponse = await axios.request(firstOptions);
        const firstData = firstResponse.data;
        const totalPages = firstData.totalPages;

        // Adiciona os competidores da primeira página
        allCompetitors = allCompetitors.concat(firstData.items || []);

        // Busca as páginas restantes, se houver
        if (totalPages > 1) {
          const pageRequests = [];
          for (let pageNumber = 2; pageNumber <= totalPages; pageNumber++) {
            const options = {
              method: 'POST',
              url: 'https://api.helena.run/core/v1/contact/filter',
              headers: {
                accept: 'application/json',
                'Content-Type': 'application/*+json',
                Authorization: HELENA_API_KEY,
              },
              data: {
                textFilter: textFilter,
                includeDetails: ['CustomFields'],
                pageNumber: pageNumber,
                pageSize: 100,
              },
            };
            pageRequests.push(axios.request(options));
          }

          // Aguarda todas as requisições das páginas restantes
          const responses = await Promise.all(pageRequests);
          responses.forEach(response => {
            allCompetitors = allCompetitors.concat(response.data.items || []);
          });
        }

        res.json({ items: allCompetitors });
      } catch (error) {
        console.error('Erro ao buscar competidores:', {
          message: error.message,
          response: error.response?.data,
        });
        res.status(error.response?.status || 500).json({
          error: 'Erro ao buscar competidores',
          details: error.response?.data || error.message,
        });
      }
    });

    // Rota para buscar competidores por categoria (usada pelo top15.html)
    app.get('/api/competitors-by-category', async (req, res) => {
      try {
        const { categoria } = req.query;
        let allCompetitors = [];

        // Primeira requisição para obter o total de páginas
        const firstOptions = {
          method: 'POST',
          url: 'https://api.helena.run/core/v1/contact/filter',
          headers: {
            accept: 'application/json',
            'Content-Type': 'application/*+json',
            Authorization: HELENA_API_KEY,
          },
          data: {
            includeDetails: ['CustomFields'],
            pageNumber: 1,
            pageSize: 100,
          },
        };

        const firstResponse = await axios.request(firstOptions);
        const firstData = firstResponse.data;
        const totalPages = firstData.totalPages;

        // Filtra os competidores da primeira página
        const firstCompetitors = firstData.items || [];
        const filteredFirstCompetitors = firstCompetitors.filter(competitor => {
          const tempo = competitor.customFields?.tempo;
          const categoriaCompetidor = competitor.customFields?.categoria;
          const hasValidTime = tempo && tempo !== "00:00" && tempo !== "00:00:00" && !(Array.isArray(tempo) && tempo[0] === "00:00");
          const hasMatchingCategory = categoriaCompetidor && categoriaCompetidor.toLowerCase() === categoria.toLowerCase();
          return hasValidTime && hasMatchingCategory;
        });

        allCompetitors = allCompetitors.concat(filteredFirstCompetitors);

        // Busca as páginas restantes, se houver
        if (totalPages > 1) {
          const pageRequests = [];
          for (let pageNumber = 2; pageNumber <= totalPages; pageNumber++) {
            const options = {
              method: 'POST',
              url: 'https://api.helena.run/core/v1/contact/filter',
              headers: {
                accept: 'application/json',
                'Content-Type': 'application/*+json',
                Authorization: HELENA_API_KEY,
              },
              data: {
                includeDetails: ['CustomFields'],
                pageNumber: pageNumber,
                pageSize: 100,
              },
            };
            pageRequests.push(axios.request(options));
          }

          // Aguarda todas as requisições das páginas restantes
          const responses = await Promise.all(pageRequests);
          responses.forEach(response => {
            const competitors = response.data.items || [];
            const filteredCompetitors = competitors.filter(competitor => {
              const tempo = competitor.customFields?.tempo;
              const categoriaCompetidor = competitor.customFields?.categoria;
              const hasValidTime = tempo && tempo !== "00:00" && tempo !== "00:00:00" && !(Array.isArray(tempo) && tempo[0] === "00:00");
              const hasMatchingCategory = categoriaCompetidor && categoriaCompetidor.toLowerCase() === categoria.toLowerCase();
              return hasValidTime && hasMatchingCategory;
            });
            allCompetitors = allCompetitors.concat(filteredCompetitors);
          });
        }

        res.json({ items: allCompetitors });
      } catch (error) {
        console.error('Erro ao buscar competidores por categoria:', {
          message: error.message,
          response: error.response?.data,
        });
        res.status(error.response?.status || 500).json({
          error: 'Erro ao buscar competidores por categoria',
          details: error.response?.data || error.message,
        });
      }
    });

    // Rota para buscar competidores com exibido-12 = undefined, null, vazio ou false E tempo válido
    app.get('/api/competitors-with-exibido-false-and-tempo', async (req, res) => {
      try {
        const options = {
          method: 'POST',
          url: 'https://api.helena.run/core/v1/contact/filter',
          headers: {
            accept: 'application/json',
            'Content-Type': 'application/*+json',
            Authorization: HELENA_API_KEY,
          },
          data: {
            includeDetails: ['CustomFields'],
          },
        };
        const response = await axios.request(options);
        const competitors = response.data.items || [];
        const filteredCompetitors = competitors.filter(competitor => {
          const tempo = competitor.customFields?.tempo;
          const exibido12 = competitor.customFields?.['exibido-12'];
          const exibidoFalse = !exibido12 || exibido12 === false || exibido12 === null || exibido12 === undefined;
          const tempoValido = tempo && tempo !== "00:00" && tempo !== "00:00:00" && !(Array.isArray(tempo) && tempo[0] === "00:00");
          return exibidoFalse && tempoValido;
        });
        res.json({ items: filteredCompetitors });
      } catch (error) {
        console.error('Erro ao buscar competidores com exibido-12 falso e tempo válido:', {
          message: error.message,
          response: error.response?.data,
        });
        res.status(error.response?.status || 500).json({
          error: 'Erro ao buscar competidores com exibido-12 falso e tempo válido',
          details: error.response?.data || error.message,
        });
      }
    });

    // Rota para atualizar o tempo de um competidor
    app.put('/api/competitors/:id', async (req, res) => {
      try {
        const { id } = req.params;
        const { tempo } = req.body;
        const options = {
          method: 'PUT',
          url: `https://api.helena.run/core/v2/contact/${id}`,
          headers: {
            accept: 'application/json',
            'Content-Type': 'application/*+json',
            Authorization: HELENA_API_KEY,
          },
          data: {
            fields: ['CustomFields'],
            customFields: {
              tempo: tempo,
            },
          },
        };
        const response = await axios.request(options);
        res.json(response.data);
      } catch (error) {
        console.error('Erro ao atualizar competidor:', {
          message: error.message,
          response: error.response?.data,
          status: error.response?.status,
        });
        res.status(error.response?.status || 500).json({
          error: 'Erro ao atualizar competidor',
          details: error.response?.data || error.message,
        });
      }
    });

    // Rota para atualizar APENAS o campo exibido-12 de um competidor
    app.put('/api/competitors/:id/exibido', async (req, res) => {
      try {
        const { id } = req.params;
        const { exibido } = req.body;
        if (exibido === undefined) {
          return res.status(400).json({ error: "O campo 'exibido' é obrigatório." });
        }
        const options = {
          method: 'PUT',
          url: `https://api.helena.run/core/v2/contact/${id}`,
          headers: {
            accept: 'application/json',
            'Content-Type': 'application/*+json',
            Authorization: HELENA_API_KEY,
          },
          data: {
            fields: ["CustomFields"],
            customFields: {
              "exibido-12": exibido.toString()
            },
          },
        };
        const response = await axios.request(options);
        res.json(response.data);
      } catch (error) {
        console.error('Erro ao atualizar campo exibido-12:', {
          message: error.message,
          response: error.response?.data,
          status: error.response?.status,
        });
        res.status(error.response?.status || 500).json({
          error: 'Erro ao atualizar campo exibido-12',
          details: error.response?.data || error.message,
        });
      }
    });

    // Rota para servir arquivos estáticos (index.html, top15.html, etc.)
    app.use('/prototipos/drop-the-hop', express.static(path.join(__dirname, '../prototipos/drop-the-hop')));

    if (process.env.NODE_ENV !== 'test') {
        if (process.env.MODE == 'HTTPS') {
            var options = {
                key: fs.readFileSync(process.env.SSL_KEY),
                cert: fs.readFileSync(process.env.SSL_CERT),
            };
            https.createServer(options, app).listen(port, function() {
                console.log(`Api rodando em https://localhost:${process.env.PORT}`);
            });
        } else {
            app.listen(process.env.PORT, "0.0.0.0", () => {
                console.log(`Api rodando em http://localhost:${process.env.PORT}`);
            });
        }
    }

    const swaggerUi = require('swagger-ui-express');
    const swaggerFile = require('./swagger_output.json');
    app.use('/doc', swaggerUi.serve, swaggerUi.setup(swaggerFile));

    module.exports = app;
})();