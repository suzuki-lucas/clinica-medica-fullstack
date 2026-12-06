const test = require('node:test');
const assert = require('node:assert/strict');
const { PatientService } = require('../../../src/services/PatientService');

test('update normaliza campos enviados e permite limpar email com null ou vazio', async () => {
    let receivedId;
    let receivedChanges;

    const repository = {
        async update(id, changes) {
            receivedId = id;
            receivedChanges = changes;
            return { id, ...changes };
        },
    };

    const service = new PatientService(repository);

    await service.update(' pat-1 ', {
        name: '  Maria José ',
        phone: '(11) 98888-7777',
        email: '',
    });

    assert.equal(receivedId, 'pat-1');
    assert.deepEqual(receivedChanges, {
        name: 'Maria José',
        normalizedName: 'maria jose',
        phone: '11988887777',
        email: null,
    });
});

test('update rejeita body vazio, campos desconhecidos, CPF inválido e nascimento futuro', async () => {
    const service = new PatientService({});

    await assert.rejects(
        () => service.update('pat-1', {}),
        (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
    );

    await assert.rejects(
        () => service.update('pat-1', { name: 'Teste', role: 'admin' }),
        (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
    );

    await assert.rejects(
        () => service.update('pat-1', { cpf: '111.111.111-11' }),
        (err) => err.statusCode === 400 && err.code === 'INVALID_CPF',
    );

    await assert.rejects(
        () => service.update('pat-1', { birthDate: '2999-01-01' }),
        (err) => err.statusCode === 400 && err.code === 'INVALID_BIRTH_DATE',
    );
});

test('delete chama deleteIfUnused com ID limpo e rejeita ID vazio', async () => {
    let deletedId;
    const repository = {
        async deleteIfUnused(id) {
            deletedId = id;
        },
    };

    const service = new PatientService(repository);
    await service.delete(' pat-1 ');
    assert.equal(deletedId, 'pat-1');

    await assert.rejects(
        () => service.delete('   '),
        (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
    );
});
