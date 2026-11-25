require('dotenv').config();
const { auth } = require('../src/config/firebase');
const { UserService } = require('../src/services/UserService');

async function main() {
  const [email, name, role] = process.argv.slice(2);
  if (!email || !name || !role) {
    console.error('Uso: node scripts/createUser.js <email> "<Nome>" <receptionist|doctor>');
    process.exit(1);
  }
  const authUser = await auth.getUserByEmail(email);
  const userService = new UserService();
  const user = await userService.create({ id: authUser.uid, name, role });
  console.log('Perfil criado:', user);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Erro:', error.code || '', error.message);
    process.exit(1);
  });